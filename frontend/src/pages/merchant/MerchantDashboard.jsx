import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  CheckCircle2,
  Clock,
  Landmark,
  RefreshCw,
  Store,
} from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import ToastBanner from '../../components/ToastBanner';
import { merchantService } from '../../services/merchantService';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { merchantNavItems } from './merchantNav';

const MERCHANT_DASHBOARD_EVENTS = [
  'merchant.payment_received',
  'merchant.payable_updated',
  'merchant.settlement_created',
  'merchant.settlement_updated',
  'merchant.transaction_updated',
];

export default function MerchantDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await merchantService.getDashboard();
      setData(res);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load merchant dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useWebSocket(MERCHANT_DASHBOARD_EVENTS, (evt) => {
    if (evt.event === 'merchant.payable_updated' && evt.data) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              total_payable_balance: evt.data.payable_balance ?? prev.total_payable_balance,
              outstanding_payable_balance:
                evt.data.outstanding_payable_balance ?? prev.outstanding_payable_balance,
            }
          : prev
      );
    }
    fetchDashboard(true);
  });

  return (
    <PortalLayout
      title="Merchant Operations Dashboard"
      subtitle="Live incoming payment tracking and payable balance summary via WebSocket"
      navItems={merchantNavItems}
    >
      <ToastBanner type="error" message={error} onClose={() => setError('')} />

      {loading && !data ? (
        <LoadingSpinner label="Loading merchant dashboard..." />
      ) : data ? (
        <div className="space-y-6">
          {/* Merchant Header Banner */}
          <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-300">
                <Store className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-2xl font-bold">{data.merchant_name}</h2>
                  <StatusBadge status={data.pos_status} />
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  Merchant ID: <strong className="font-mono text-white">{data.merchant_id}</strong> • POS Terminal Status:{' '}
                  <strong className="text-white">{data.pos_status}</strong>
                </p>
              </div>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-xl px-5 py-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Outstanding Payable Balance
              </p>
              <p className="mt-1 text-2xl font-bold text-white">
                {formatCurrency(data.outstanding_payable_balance, data.currency)}
              </p>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Incoming Payments"
              value={data.total_incoming_payments}
              subtitle="All customer payment requests"
              icon={ArrowDownLeft}
              accent="blue"
            />
            <StatCard
              title="Successful Payments"
              value={data.total_successful_payments}
              subtitle={`Volume: ${formatCurrency(data.successful_volume, data.currency)}`}
              icon={CheckCircle2}
              accent="green"
            />
            <StatCard
              title="Pending Payments"
              value={data.pending_payments}
              subtitle={`Excluded from payable (${formatCurrency(data.pending_volume, data.currency)})`}
              icon={Clock}
              accent="amber"
            />
            <StatCard
              title="Outstanding Payable"
              value={formatCurrency(data.outstanding_payable_balance, data.currency)}
              subtitle={`Total earned: ${formatCurrency(data.total_payable_balance, data.currency)}`}
              icon={Landmark}
              accent="slate"
            />
          </div>

          {/* Recent Transactions */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Recent Incoming Transactions</h3>
                <p className="text-xs text-slate-500">
                  Only LEDGER_POSTED transactions increase your payable balance
                </p>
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
                  to="/merchant/payments"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  View All
                </Link>
              </div>
            </div>

            {data.recent_transactions.length === 0 ? (
              <EmptyState
                title="No incoming payments yet"
                description="Customer payments directed to your merchant ID will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3">Transaction ID</th>
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-6 py-3">Mobile</th>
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
                        <td className="px-6 py-3.5 font-medium text-slate-900">{txn.customer_name}</td>
                        <td className="px-6 py-3.5 text-xs text-slate-600">{txn.customer_mobile}</td>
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

