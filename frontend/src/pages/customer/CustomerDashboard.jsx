import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import ToastBanner from '../../components/ToastBanner';
import { customerService } from '../../services/customerService';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { customerNavItems } from './customerNav';

const CUSTOMER_DASHBOARD_EVENTS = [
  'transaction.created',
  'transaction.updated',
  'payment.success',
  'payment.failed',
  'wallet.balance_updated',
  'transaction.settlement_updated',
];

export default function CustomerDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await customerService.getDashboard();
      setData(res);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load customer dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useWebSocket(CUSTOMER_DASHBOARD_EVENTS, (evt) => {
    if (evt.event === 'wallet.balance_updated' && evt.data?.balance !== undefined) {
      setData((prev) => (prev ? { ...prev, balance: evt.data.balance } : prev));
    }
    fetchDashboard(true);
  });

  return (
    <PortalLayout
      title="Customer Wallet Dashboard"
      subtitle="Monitor available balance, pending authorizations, and payment status"
      navItems={customerNavItems}
    >
      <ToastBanner type="error" message={error} onClose={() => setError('')} />

      {loading && !data ? (
        <LoadingSpinner label="Loading wallet overview..." />
      ) : data ? (
        <div className="space-y-6">
          {/* Account & Wallet Header Card */}
          <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                Active Digital Wallet
              </p>
              <h2 className="mt-1 text-2xl font-bold">{data.customer_name}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300">
                <span>Mobile: <strong className="text-white">{data.mobile}</strong></span>
                <span>Wallet ID: <strong className="font-mono text-white">{data.wallet_id}</strong></span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="bg-slate-800/80 border border-slate-700 rounded-xl px-5 py-3.5">
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Available Balance
                </p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {formatCurrency(data.balance, data.currency)}
                </p>
              </div>
              <Link
                to="/customer/pay"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
              >
                New Payment
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Available Balance"
              value={formatCurrency(data.balance, data.currency)}
              subtitle={data.wallet_id}
              icon={Wallet}
              accent="blue"
            />
            <StatCard
              title="Total Transactions"
              value={data.total_transactions}
              subtitle="All initiated payments"
              icon={Activity}
              accent="slate"
            />
            <StatCard
              title="Successful Payments"
              value={data.successful_payments}
              subtitle="LEDGER_POSTED"
              icon={CheckCircle2}
              accent="green"
            />
            <StatCard
              title="Pending Payments"
              value={data.pending_payments}
              subtitle="PROVIDER_PENDING"
              icon={Clock}
              accent="amber"
            />
          </div>

          {/* Recent Transactions */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Recent Transactions</h3>
                <p className="text-xs text-slate-500">Live updates via WebSocket</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => fetchDashboard(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
                <Link
                  to="/customer/transactions"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  View All
                </Link>
              </div>
            </div>

            {data.recent_transactions.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                description="Initiate a Food or Water payment to get started."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3">Transaction ID</th>
                      <th className="px-6 py-3">Merchant</th>
                      <th className="px-6 py-3">Category</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                      <th className="px-6 py-3">Date & Time</th>
                      <th className="px-6 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.recent_transactions.map((txn) => (
                      <tr key={txn.transaction_id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-800">
                          {txn.transaction_id}
                        </td>
                        <td className="px-6 py-3.5 text-slate-900 font-medium">
                          {txn.merchant_name}
                        </td>
                        <td className="px-6 py-3.5 text-slate-600">{txn.category}</td>
                        <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                          {formatCurrency(txn.amount, txn.currency)}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-slate-500">
                          {formatDateTime(txn.created_at)}
                        </td>
                        <td className="px-6 py-3.5">
                          <StatusBadge status={txn.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </PortalLayout>
  );
}

