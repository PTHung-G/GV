/**
 * Real server-side authentication.
 *
 * Replaces the browser-only simulation: passwords are hashed with scrypt,
 * sessions are rows in `auth_sessions`, and the browser only ever holds an
 * opaque HttpOnly cookie. API routes read the identity from that cookie, never
 * from a client-supplied user id.
 *
 * Two session kinds exist:
 *   user    — a normal signed-in teacher.
 *   capture — a phone that was paired by QR and may only upload pages.
 */
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies, headers } from 'next/headers';
import { query, queryOne, withTransaction } from './db';
import { HttpError } from './http';
import { logAuditEvent, type UserPlan } from './credits';
import { FREE_MONTHLY_CREDITS, refreshMonthlyCredits } from './credit-wallet';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = 'sdt_session';
export const CAPTURE_COOKIE = 'sdt_grading_capture';
const USER_TTL_MINUTES = 30 * 24 * 60;
const CAPTURE_TTL_MINUTES = 120;

export type UserRole = 'teacher' | 'admin';
export type UserStatus = 'active' | 'suspended';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  points: number;
  role: UserRole;
  plan: UserPlan;
  status: UserStatus;
  credits: number;
  creditsUsedTotal: number;
  monthlyCreditQuota: number;
  monthlyCreditsRemaining: number;
  welcomeCreditsAvailable: boolean;
  school: string;
  subjectFocus: string;
  phone: string;
  createdAt: string;
  lastLoginAt: string | null;
};

export type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  avatar_color: string;
  points: number;
  role: UserRole;
  plan: UserPlan;
  status: UserStatus;
  credits: number;
  credits_used_total: number;
  monthly_credit_quota: number;
  monthly_credits_remaining: number;
  welcome_bonus_claimed_at: Date | null;
  school: string;
  subject_focus: string;
  phone: string;
  created_at: string | Date;
  last_login_at: string | Date | null;
};

export type SessionKind = 'user' | 'capture';

const AVATAR_COLORS = ['#3358f4', '#0f7b6c', '#d9730d', '#6940a5', '#c14c8a', '#b03a2e'];

export function toUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarColor: row.avatar_color,
    points: row.points,
    role: row.role === 'admin' ? 'admin' : 'teacher',
    plan: row.plan === 'pro' || row.plan === 'school' ? row.plan : 'free',
    status: row.status === 'suspended' ? 'suspended' : 'active',
    credits: Number(row.credits ?? 0),
    creditsUsedTotal: Number(row.credits_used_total ?? 0),
    monthlyCreditQuota: Number(row.monthly_credit_quota ?? 500),
    monthlyCreditsRemaining: Number(row.monthly_credits_remaining ?? 0),
    welcomeCreditsAvailable: row.plan === 'free' && !row.welcome_bonus_claimed_at,
    school: row.school ?? '',
    subjectFocus: row.subject_focus ?? '',
    phone: row.phone ?? '',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
    lastLoginAt: row.last_login_at
      ? row.last_login_at instanceof Date
        ? row.last_login_at.toISOString()
        : String(row.last_login_at)
      : null,
  };
}

export function colorFor(email: string): string {
  let hash = 0;
  for (let i = 0; i < email.length; i += 1) hash = (hash * 31 + email.charCodeAt(i)) % 9973;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'Giáo viên';
  const pretty = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return pretty || 'Giáo viên';
}

// ---------------------------------------------------------------- passwords

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const derived = await scrypt(password, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
}

// ------------------------------------------------------------------- users

const USER_SELECT = `id, email, name, password_hash, avatar_color, points,
  role, plan, status, credits, credits_used_total, monthly_credit_quota, monthly_credits_remaining, welcome_bonus_claimed_at,
  school, subject_focus, phone, created_at, last_login_at`;

function isConfiguredAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS ?? '';
  const set = new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  return set.has(email.trim().toLowerCase());
}

function hasConfiguredAdmins(): boolean {
  return (process.env.ADMIN_EMAILS ?? '').split(',').some((s) => s.trim().length > 0);
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  return queryOne<UserRow>(
    `select ${USER_SELECT}
       from users where lower(email) = lower($1)`,
    [email],
  );
}

export async function findUserById(id: string): Promise<UserRow | null> {
  return queryOne<UserRow>(
    `select ${USER_SELECT} from users where id = $1`,
    [id],
  );
}

export async function createUser(input: {
  email: string;
  name?: string;
  password?: string;
}): Promise<UserRow> {
  const name = input.name?.trim() || nameFromEmail(input.email);
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const { row, role, starterCredits } = await withTransaction(async client => {
    // Serialize first-admin bootstrap so concurrent signups on an empty DB cannot both become admin.
    await client.query(`select pg_advisory_xact_lock(742910483)`);
    let resolvedRole: UserRole = 'teacher';
    if (isConfiguredAdminEmail(input.email)) {
      resolvedRole = 'admin';
    } else if (!hasConfiguredAdmins()) {
      const { rows: [hasAdmin] } = await client.query<{ exists: boolean }>(
        `select exists(select 1 from users where role = 'admin') as exists`,
      );
      if (!hasAdmin?.exists) resolvedRole = 'admin';
    }
    const credits = resolvedRole === 'admin' ? 5000 : FREE_MONTHLY_CREDITS;
    const plan: UserPlan = resolvedRole === 'admin' ? 'pro' : 'free';
    const { rows: [account] } = await client.query<UserRow>(
      `insert into users (email, name, password_hash, avatar_color, role, plan, credits, monthly_credit_quota,
                           monthly_credits_remaining, last_login_at)
       values ($1, $2, $3, $4, $5, $6, $7, $7, $8, now()) returning ${USER_SELECT}`,
      [input.email, name, passwordHash, colorFor(input.email), resolvedRole, plan, credits, plan === 'free' ? credits : 0],
    );
    await client.query(
      `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note)
       values ($1, $2, $2, $3, $4, $5)`,
      [account.id, credits, plan === 'free' ? 'plan_grant' : 'welcome',
        plan === 'free' ? 'monthly_free' : 'system',
        plan === 'free' ? '500 credit miễn phí trong tháng' : 'Credit khởi tạo tài khoản'],
    );
    return { row: account, role: resolvedRole, starterCredits: credits };
  });

  await logAuditEvent({
    userId: row.id,
    actorId: row.id,
    action: 'auth.register',
    targetType: 'user',
    targetId: row.id,
    detail: { email: row.email, role, starterCredits },
  });

  return row;
}

export async function touchUserLogin(userId: string): Promise<void> {
  await query(`update users set last_login_at = now() where id = $1`, [userId]).catch(() => {});
}

// ---------------------------------------------------------------- sessions

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(
  userId: string,
  kind: SessionKind = 'user',
  scope: Record<string, unknown> = {},
  ttlMinutes?: number,
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const minutes = ttlMinutes ?? (kind === 'capture' ? CAPTURE_TTL_MINUTES : USER_TTL_MINUTES);
  await query(
    `insert into auth_sessions (token_hash, user_id, kind, scope, expires_at)
     values ($1, $2, $3, $4, now() + make_interval(mins => $5::int))`,
    [hashToken(token), userId, kind, JSON.stringify(scope), minutes],
  );
  return token;
}

export async function revokeSession(token: string): Promise<void> {
  await query(`delete from auth_sessions where token_hash = $1`, [hashToken(token)]);
}

export type SessionRecord = {
  user_id: string;
  kind: SessionKind;
  scope: Record<string, unknown>;
};

export async function findSession(token: string): Promise<SessionRecord | null> {
  return queryOne<SessionRecord>(
    `select user_id, kind, scope from auth_sessions
      where token_hash = $1 and expires_at > now()`,
    [hashToken(token)],
  );
}

/** Secure cookies only when the browser actually reached us over HTTPS. */
async function cookieSecurity(): Promise<boolean> {
  if (process.env.COOKIE_SECURE?.trim().toLowerCase() === 'true') return true;
  const headerList = await headers();
  const proto = headerList.get('x-forwarded-proto') ?? 'http';
  return proto.split(',')[0]?.trim() === 'https';
}

export async function setSessionCookie(token: string, kind: SessionKind = 'user'): Promise<void> {
  const store = await cookies();
  const cookieName = kind === 'capture' ? CAPTURE_COOKIE : SESSION_COOKIE;
  store.set(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: await cookieSecurity(),
    path: '/',
    maxAge: (kind === 'capture' ? CAPTURE_TTL_MINUTES : USER_TTL_MINUTES) * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: await cookieSecurity(), path: '/', maxAge: 0 });
}

export async function clearCaptureCookie(): Promise<void> {
  const store = await cookies();
  store.set(CAPTURE_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: await cookieSecurity(), path: '/', maxAge: 0 });
}

export async function sessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

export async function captureToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(CAPTURE_COOKIE)?.value ?? store.get(SESSION_COOKIE)?.value ?? null;
}

// --------------------------------------------------------------- identity

async function findCurrentUser(id: string) {
  await refreshMonthlyCredits(id);
  return findUserById(id);
}

export async function currentUser(): Promise<AuthUser | null> {
  const token = await sessionToken();
  if (!token) return null;
  const session = await findSession(token);
  if (!session || session.kind !== 'user') return null;
  const row = await findCurrentUser(session.user_id);
  if (!row || row.status === 'suspended') return null;
  return toUser(row);
}

export async function requireUser(): Promise<AuthUser> {
  const token = await sessionToken();
  if (!token) throw new HttpError(401, 'Bạn cần đăng nhập để tiếp tục.', 'unauthenticated');
  const session = await findSession(token);
  if (!session || session.kind !== 'user') {
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'unauthenticated');
  }
  const row = await findCurrentUser(session.user_id);
  if (!row) throw new HttpError(401, 'Bạn cần đăng nhập để tiếp tục.', 'unauthenticated');
  if (row.status === 'suspended') {
    throw new HttpError(403, 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ quản trị viên.', 'account_suspended');
  }
  return toUser(row);
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireUser();
  if (user.role !== 'admin') {
    throw new HttpError(403, 'Chỉ quản trị viên mới có quyền truy cập khu vực này.', 'forbidden');
  }
  return user;
}

export type CaptureIdentity = { userId: string; sessionId: string };

/** Identity of a paired phone; scope carries the grading session it may feed. */
export async function currentCapture(): Promise<CaptureIdentity | null> {
  const token = await captureToken();
  if (!token) return null;
  const session = await findSession(token);
  if (!session || session.kind !== 'capture') return null;
  const sessionId = session.scope?.sessionId;
  if (typeof sessionId !== 'string') return null;
  return { userId: session.user_id, sessionId };
}
