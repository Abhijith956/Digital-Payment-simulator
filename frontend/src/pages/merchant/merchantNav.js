import { ArrowDownLeft, Landmark, LayoutDashboard } from 'lucide-react';

export const merchantNavItems = [
  { to: '/merchant/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/merchant/payments', label: 'Incoming Payments', icon: ArrowDownLeft },
  { to: '/merchant/settlements', label: 'Settlements', icon: Landmark },
];

