import {
  Activity,
  BookOpen,
  CheckSquare,
  Landmark,
  LayoutDashboard,
} from 'lucide-react';

export const adminNavItems = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/transactions', label: 'Transactions', icon: Activity },
  { to: '/admin/settlements', label: 'Settlements', icon: Landmark },
  { to: '/admin/ledger', label: 'Ledger Inspector', icon: BookOpen },
  { to: '/admin/reconciliation', label: 'Reconciliation', icon: CheckSquare },
];

