import { History, LayoutDashboard, Send } from 'lucide-react';

export const customerNavItems = [
  { to: '/customer/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/customer/pay', label: 'Initiate Payment', icon: Send },
  { to: '/customer/transactions', label: 'Transaction History', icon: History },
];

