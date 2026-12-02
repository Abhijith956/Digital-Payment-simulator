import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Landmark, RefreshCw, Wallet } from 'lucide-react';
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

const MERCHANT_SETTLEMENT_EVENTS = [
  'merchant.settlement_created',
  'merchant.settlement_updated',
  'merchant.payable_updated',
];

export default function MerchantSettlements() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSettlements = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await merchantService.getSettlements();
      setData(res);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load settlement history.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettlements();
  }, [fetchSettlements]);

  useWebSocket(MERCHANT_SETTLEMENT_EVENTS, () => {
    fetchSettlements(true);
  });

  return (
    <PortalLayout
      title="Merchant Settlements"
      subtitle="Simulated settlement batches and payable balance breakdown"
      navItems={merchantNavItems}
    >
      <ToastBanner type="error" message={error} onClose={() => setError('')} />

      {loading && !data ? (
        <LoadingSpinner label="Loading settlements..." />
      ) : data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Total Payable Balance"
              value={formatCurrency(data.total_payable_balance, data.currency)}
              subtitle="Cumulative LEDGER_POSTED earnings"
              icon={Wallet}
              accent="blue"
            />
            <StatCard
              title="Outstanding Payable Balance"
              value={formatCurrency(data.outstanding_payable_balance, data.currency)}
              subtitle="Awaiting settlement batch"
              icon={Landmark}
              accent="amber"
            />
            <StatCard
              title="Total Simulated Settled"
              value={formatCurrency(data.total_settled_amount, data.currency)}
              subtitle="Included in simulated batches"
              icon={CheckCircle2}
              accent="green"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Settlement History</h3>
                <p className="text-xs text-slate-500">
                  Simulated batches only (no live bank payouts)
                </p>
              </div>
              <button
                type="button"
                onClick={() => fetchSettlements()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>

            {data.settlements.length === 0 ? (
              <EmptyState
                title="No settlement batches yet"
                description="Once operations processes a settlement batch for your successful payments, it will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3">Batch Reference</th>
                      <th className="px-6 py-3 text-center">Transactions</th>
                      <th className="px-6 py-3 text-right">Settlement Amount</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Settlement Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.settlements.map((batch) => (
                      <tr key={batch.batch_reference} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-800">
                          {batch.batch_reference}
                        </td>
                        <td className="px-6 py-3.5 text-center font-medium text-slate-700">
                          {batch.transaction_count}
                        </td>
                        <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                          {formatCurrency(batch.total_amount, 'LRD')}
                        </td>
                        <td className="px-6 py-3.5">
                          <StatusBadge status={batch.status} />
                        </td>
                        <td className="px-6 py-3.5 text-xs text-slate-500">
                          {formatDateTime(batch.created_at)}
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

