import type { Metadata } from 'next';
import { AccountDashboard } from '@/components/account/account-dashboard';

export const metadata: Metadata = {
  title: 'Tài khoản & Credit AI',
  description: 'Quản lý hồ sơ giáo viên, số dư credit, lịch sử sử dụng AI và bảo mật phiên đăng nhập.',
};

export default function AccountPage() {
  return <AccountDashboard />;
}
