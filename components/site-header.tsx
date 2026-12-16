'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, Coins, LayoutGrid, LogOut, Menu, MessageSquareHeart, ShieldCheck, UserRound, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useDocs } from '@/lib/docs-store';
import { ThemeSwitcher } from '@/lib/theme-context';
import { useAdminAlertBadge } from '@/lib/use-admin-alerts';
import { cn } from '@/lib/utils';
import { basePath } from '@/lib/api-url';
import { APP_NAME } from '@/lib/site';
import { Dropdown } from '@/components/ui/dropdown';

export function Logo({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('brand-logo inline-block', className)}>
      <img src={basePath('/brand/logo-light.png')} alt="" width={800} height={800} className="brand-logo-light h-full w-full object-contain" />
      <img src={basePath('/brand/logo-dark.png')} alt="" width={800} height={800} className="brand-logo-dark h-full w-full object-contain" />
    </span>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={className}>{APP_NAME}</span>;
}

export function BrandLink({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label={`${APP_NAME} - về trang chủ`}
      className={cn('flex min-w-0 w-fit items-center gap-2 rounded-md px-1.5 py-1 hover:bg-surface-3', className)}
    >
      <Logo className="size-7 shrink-0" />
      <Wordmark className="max-w-[175px] truncate text-[15px] font-semibold tracking-tight text-ink sm:max-w-none" />
    </Link>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-9 shrink-0 items-center rounded-md px-3 text-[15px] font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink',
        active && 'bg-surface-3 font-semibold text-ink',
      )}
    >
      {children}
    </Link>
  );
}

function CreateExamButton() {
  const { openNew } = useDocs();
  const { user, openDialog } = useAuth();
  return (
    <button
      type="button"
      onClick={() => (user ? openNew() : openDialog('Đăng nhập để soạn đề mới'))}
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-[15px] font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink"
    >
      Soạn đề
    </button>
  );
}

const PLAN_LABELS: Record<string, string> = {
  free: 'Miễn phí',
  pro: 'Pro',
  school: 'Trường học',
};

function AccountMenu() {
  const { user, openDialog, logout } = useAuth();
  const alertBadge = useAdminAlertBadge(user?.role === 'admin');

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => openDialog()}
        aria-label="Đăng nhập"
        className="flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[14px] font-semibold text-white transition-colors hover:bg-accent-hover"
      >
        <UserRound className="size-4" aria-hidden />
        Đăng nhập
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      {user.role === 'admin' ? (
        <Link
          href={alertBadge.count > 0 ? '/admin?tab=pipeline' : '/admin'}
          title={
            alertBadge.count > 0
              ? `Có ${alertBadge.count} cảnh báo model AI cần kiểm tra ngay`
              : 'Trung tâm Quản trị & Tracking AI'
          }
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold transition-colors',
            alertBadge.count > 0
              ? 'border-danger bg-danger-soft text-danger hover:bg-danger hover:text-white'
              : 'hidden border-line bg-accent-soft text-accent hover:border-line-strong md:inline-flex',
          )}
        >
          {alertBadge.count > 0 ? (
            <>
              <span className="size-2 rounded-full bg-danger animate-pulse" aria-hidden />
              <AlertTriangle className="size-3.5" aria-hidden />
              <span>{alertBadge.allDown ? 'AI sập!' : `${alertBadge.count} lỗi AI`}</span>
            </>
          ) : (
            <>
              <ShieldCheck className="size-3.5" aria-hidden />
              <span>Admin</span>
            </>
          )}
        </Link>
      ) : null}
      <Link
        href="/account"
        title={`Số dư ${(user.credits ?? 0).toLocaleString('vi-VN')} credit AI — bấm để quản lý`}
        className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-[12.5px] font-semibold tabular-nums text-ink transition-colors hover:border-line-strong hover:bg-surface-3"
      >
        <Coins className="size-3.5 text-accent" aria-hidden />
        <span>{(user.credits ?? 0).toLocaleString('vi-VN')}</span>
        <span className="hidden text-[11px] font-medium text-ink-3 sm:inline">cr</span>
      </Link>
      <Dropdown
        align="end"
        className="w-[264px]"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="flex h-10 items-center gap-2 rounded-md px-1.5 hover:bg-surface-3"
          >
            <span
              className="grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
              style={{ backgroundColor: user.avatarColor }}
            >
              {user.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block max-w-[140px] truncate text-[13px] font-medium text-ink">{user.name}</span>
              <span className="block max-w-[140px] truncate text-[11px] text-ink-3">{user.email}</span>
            </span>
            <ChevronDown className="size-3.5 text-ink-4" aria-hidden />
          </button>
        )}
      >
        {(close) => (
          <>
            <div className="px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[13px] font-semibold text-ink">{user.name}</p>
                <span className="shrink-0 rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-2">
                  {user.role === 'admin' ? 'Admin' : PLAN_LABELS[user.plan] ?? user.plan}
                </span>
              </div>
              <p className="truncate text-[12px] text-ink-3">{user.email}</p>
              <div className="mt-2 flex items-center justify-between rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-[12px]">
                <span className="text-ink-3">Số dư Credit</span>
                <span className="font-semibold tabular-nums text-ink">
                  {(user.credits ?? 0).toLocaleString('vi-VN')} cr
                </span>
              </div>
            </div>
            <div className="my-1 h-px bg-line" />
            <Link
              href="/account"
              onClick={close}
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[14px] text-ink hover:bg-surface-3"
            >
              <Coins className="size-4 text-ink-3" /> Tài khoản &amp; Credit
            </Link>
            <button
              type="button"
              onClick={() => {
                close();
                window.dispatchEvent(new CustomEvent('sdt:open-feedback'));
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] text-ink hover:bg-surface-3"
            >
              <MessageSquareHeart className="size-4 text-ink-3" /> Khảo sát &amp; Góp ý
            </button>
            {user.role === 'admin' ? (
              <Link
                href={alertBadge.count > 0 ? '/admin?tab=pipeline' : '/admin'}
                onClick={close}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-[14px] font-medium',
                  alertBadge.count > 0
                    ? 'bg-danger-soft text-danger'
                    : 'text-accent hover:bg-accent-soft',
                )}
              >
                <span className="flex items-center gap-2">
                  {alertBadge.count > 0 ? (
                    <AlertTriangle className="size-4" />
                  ) : (
                    <ShieldCheck className="size-4 text-accent" />
                  )}
                  Quản trị &amp; Tracking
                </span>
                {alertBadge.count > 0 ? (
                  <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10.5px] font-bold text-white">
                    {alertBadge.count}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <Link
              href="/my-exams"
              onClick={close}
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[14px] text-ink hover:bg-surface-3"
            >
              <UserRound className="size-4 text-ink-3" /> Đề thi của tôi
            </Link>
            <Link
              href="/hub"
              onClick={close}
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[14px] text-ink hover:bg-surface-3"
            >
              <LayoutGrid className="size-4 text-ink-3" /> Sảnh tính năng
            </Link>
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              onClick={() => {
                logout();
                close();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] text-danger hover:bg-danger-soft"
            >
              <LogOut className="size-4" /> Đăng xuất
            </button>
          </>
        )}
      </Dropdown>
    </div>
  );
}

function MainNav({ className }: { className?: string }) {
  return (
    <nav aria-label="Điều hướng chính" className={className}>
      <NavLink href="/hub">Sảnh tính năng</NavLink>
      <CreateExamButton />
      <NavLink href="/exams">Đề thi cộng đồng</NavLink>
      <NavLink href="/my-exams">Đề thi của tôi</NavLink>
      <NavLink href="/grading">Chấm bài</NavLink>
    </nav>
  );
}

const MOBILE_LINKS = [
  { href: '/hub', label: 'Sảnh tính năng' },
  { href: '/my-exams', label: 'Đề thi của tôi' },
  { href: '/chuyen-doi', label: 'Chuyển PDF / Ảnh' },
  { href: '/ma-tran', label: 'Ma trận đề thi' },
  { href: '/question-bank', label: 'Kho câu hỏi' },
  { href: '/exam-releases', label: 'Bộ mã đề' },
  { href: '/grading', label: 'Chấm bài thi' },
  { href: '/classes', label: 'Quản lý lớp học' },
  { href: '/exams', label: 'Đề thi cộng đồng' },
  { href: '/account', label: 'Tài khoản & Credit' },
  { href: '/about', label: 'Giới thiệu' },
];

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-surface">
      <div className="flex h-14 items-center justify-between gap-2 px-(--gutter) xl:grid xl:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center justify-start gap-1">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink xl:hidden"
          >
            {mobileOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
          <BrandLink className="-ml-1" />
        </div>
        <MainNav className="hidden items-center gap-1 xl:flex" />
        <div className="col-start-3 flex items-center justify-end gap-2">
          <ThemeSwitcher compact className="hidden sm:inline-flex" />
          <AccountMenu />
        </div>
      </div>
      {mobileOpen ? (
        <nav
          aria-label="Điều hướng di động"
          className="border-t border-line bg-surface px-(--gutter) py-3 xl:hidden"
        >
          <div className="grid gap-1 sm:grid-cols-2">
            {MOBILE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex h-10 items-center rounded-md px-3 text-[14.5px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
            {user?.role === 'admin' ? (
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex h-10 items-center gap-2 rounded-md px-3 text-[14.5px] font-semibold text-accent hover:bg-accent-soft"
              >
                <ShieldCheck className="size-4" aria-hidden /> Quản trị &amp; Tracking
              </Link>
            ) : null}
          </div>
          <div className="mt-2 border-t border-line pt-2 sm:hidden">
            <ThemeSwitcher className="w-full" />
          </div>
        </nav>
      ) : null}
    </header>
  );
}
