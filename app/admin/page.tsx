import type { Metadata } from 'next';
import { AdminDashboard } from '@/components/admin/admin-dashboard';

export const metadata: Metadata = {
  title: 'Quản trị & Tracking AI',
  description: 'Bảng điều khiển quản trị người dùng, sổ cái credit, token AI và nhật ký bảo mật toàn hệ thống.',
};

export default function AdminPage() {
  return <AdminDashboard />;
}
