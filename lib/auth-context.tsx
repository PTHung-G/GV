'use client';

/**
 * Client-side view of the server session.
 *
 * The browser no longer decides who is signed in: it asks `/api/auth/me` and
 * the server answers from an HttpOnly cookie. The public shape of this hook is
 * unchanged so existing components keep working.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { basePath } from './api-url';

export type User = {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  points: number;
  role: 'teacher' | 'admin';
  plan: 'free' | 'pro' | 'school';
  status: 'active' | 'suspended';
  credits: number;
  creditsUsedTotal: number;
  monthlyCreditQuota: number;
  monthlyCreditsRemaining?: number;
  welcomeCreditsAvailable?: boolean;
  school: string;
  subjectFocus: string;
  phone: string;
  createdAt: string;
  lastLoginAt: string | null;
};

type AuthState = {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, offerFirstExam?: boolean) => Promise<void>;
  firstExamOfferOpen: boolean;
  dismissFirstExamOffer: () => void;
  firstExamDocId: string | null;
  startFirstExam: (docId: string) => void;
  firstExamSampleDocId: string | null;
  consumeFirstExamSample: (docId: string) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  dialogOpen: boolean;
  openDialog: (reason?: string, mode?: 'login' | 'register') => void;
  dialogMode: 'login' | 'register';
  closeDialog: () => void;
  dialogReason: string;
  logoutError: string;
  clearLogoutError: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

type ApiPayload = { user?: User | null; error?: string };

function sameUser(a: User | null, b: User | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.email === b.email &&
    a.avatarColor === b.avatarColor &&
    a.points === b.points &&
    a.role === b.role &&
    a.plan === b.plan &&
    a.status === b.status &&
    a.credits === b.credits &&
    a.creditsUsedTotal === b.creditsUsedTotal &&
    a.monthlyCreditsRemaining === b.monthlyCreditsRemaining &&
    a.welcomeCreditsAvailable === b.welcomeCreditsAvailable &&
    a.school === b.school &&
    a.subjectFocus === b.subjectFocus
  );
}

async function postAuth(path: string, body?: unknown): Promise<User> {
  let res: Response;
  try {
    res = await fetch(basePath(path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra kết nối mạng rồi thử lại.');
  }

  const data = (await res.json().catch(() => null)) as ApiPayload | null;
  if (!res.ok || !data?.user) {
    throw new Error(data?.error || 'Không đăng nhập được.');
  }
  return data.user;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogReason, setDialogReason] = useState('');
  const [dialogMode, setDialogMode] = useState<'login' | 'register'>('login');
  const [logoutError, setLogoutError] = useState('');
  const [firstExamOfferFor, setFirstExamOfferFor] = useState<string | null>(null);
  const [firstExam, setFirstExam] = useState<{ ownerId: string; docId: string; samplePending: boolean } | null>(null);
  const authVersion = useRef(0);
  const notify = () => { try { localStorage.setItem('sdt.auth.changed', crypto.randomUUID()); } catch { /* storage may be disabled */ } };

  useEffect(() => {
    let cancelled = false;
    const version = ++authVersion.current;
    (async () => {
      try {
        const res = await fetch(basePath('/api/auth/me'), { cache: 'no-store' });
        const data = (await res.json()) as ApiPayload;
        const nextUser = data?.user ?? null;
        if (!cancelled && version === authVersion.current) {
          setUser((prev) => (sameUser(prev, nextUser) ? prev : nextUser));
        }
      } catch {
        if (!cancelled && version === authVersion.current) {
          setUser((prev) => (prev === null ? prev : null));
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sync = async () => {
      const version = ++authVersion.current;
      try {
        const response = await fetch(basePath('/api/auth/me'), { cache: 'no-store' });
        const data = await response.json();
        const nextUser = (data?.user ?? null) as User | null;
        if (response.ok && version === authVersion.current) {
          setUser((prev) => (sameUser(prev, nextUser) ? prev : nextUser));
        }
      } catch { /* retain current identity during network outages */ }
    };
    const changed = (event: StorageEvent) => { if (event.key === 'sdt.auth.changed') void sync(); };
    window.addEventListener('storage', changed);
    window.addEventListener('focus', sync);
    return () => { window.removeEventListener('storage', changed); window.removeEventListener('focus', sync); };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const version = ++authVersion.current;
    const next = await postAuth('/api/auth/login', { email, password });
    if (version !== authVersion.current) return;
    setUser(next);
    setFirstExamOfferFor(null);
    setFirstExam(null);
    notify();
    setDialogOpen(false);
  }, []);

  const register = useCallback(async (email: string, password: string, name: string, offerFirstExam = false) => {
    const version = ++authVersion.current;
    const next = await postAuth('/api/auth/register', { email, password, name });
    if (version !== authVersion.current) return;
    setUser(next);
    setFirstExamOfferFor(offerFirstExam && next.role === 'teacher' ? next.id : null);
    setFirstExam(null);
    notify();
    setDialogOpen(false);
  }, []);

  const dismissFirstExamOffer = useCallback(() => setFirstExamOfferFor(null), []);
  const startFirstExam = useCallback((docId: string) => {
    if (!user || user.id !== firstExamOfferFor) return;
    setFirstExam({ ownerId: user.id, docId, samplePending: true });
  }, [user, firstExamOfferFor]);
  const consumeFirstExamSample = useCallback((docId: string) => {
    setFirstExam((current) => current?.docId === docId && current.samplePending ? { ...current, samplePending: false } : current);
  }, []);

  const logout = useCallback(async () => {
    const version = ++authVersion.current;
    try {
      const response = await fetch(basePath('/api/auth/logout'), { method: 'POST' });
      if (!response.ok) throw new Error('Chưa đăng xuất được. Vui lòng thử lại.');
      if (version === authVersion.current) {
        setUser(null);
        setFirstExamOfferFor(null);
        setFirstExam(null);
      }
      setLogoutError('');
      notify();
    } catch {
      setLogoutError('Chưa đăng xuất được. Kiểm tra kết nối và thử lại.');
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const version = ++authVersion.current;
    try {
      const response = await fetch(basePath('/api/auth/me'), { cache: 'no-store' });
      const data = await response.json();
      const nextUser = (data?.user ?? null) as User | null;
      if (response.ok && version === authVersion.current) {
        setUser((prev) => (sameUser(prev, nextUser) ? prev : nextUser));
      }
    } catch {
      /* retain current identity during transient outages */
    }
  }, []);

  const activeFirstExam = firstExam?.ownerId === user?.id ? firstExam : null;
  const firstExamOfferOpen = Boolean(user && user.id === firstExamOfferFor);
  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      login,
      register,
      firstExamOfferOpen,
      dismissFirstExamOffer,
      firstExamDocId: activeFirstExam?.docId ?? null,
      startFirstExam,
      firstExamSampleDocId: activeFirstExam?.samplePending ? activeFirstExam.docId : null,
      consumeFirstExamSample,
      logout,
      refreshUser,
      dialogOpen,
      dialogMode,
      openDialog: (reason = '', mode = 'login') => {
        setDialogMode(mode);
        setDialogReason(reason);
        setDialogOpen(true);
      },
      closeDialog: () => setDialogOpen(false),
      dialogReason,
      logoutError,
      clearLogoutError: () => setLogoutError(''),
    }),
    [user, ready, login, register, firstExamOfferOpen, dismissFirstExamOffer, activeFirstExam, startFirstExam, consumeFirstExamSample, logout, refreshUser, dialogOpen, dialogReason, dialogMode, logoutError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
