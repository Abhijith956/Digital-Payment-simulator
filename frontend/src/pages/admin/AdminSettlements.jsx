import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Landmark, Play, RefreshCw, X } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import StatusBadge from '../../components/StatusBadge';
import ConfirmDialog from '../../components/ConfirmDialog';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import ToastBanner from '../../components/ToastBanner';
import { adminService } from '../../services/adminService';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { adminNavItems } from './adminNav';

const ADMIN_SETTLEMENT_EVENTS = [
  'admin.payment_processed',
  'admin.settlement_created',
  'admin.settlement_updated',
];

export default function AdminSettlements() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: 'success', message: '' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [targetMerchant, setTargetMerchant] = useState(null);
  const [creating, setCreating] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);

  const fetchSettlements = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await adminService.getSettlements();
      setData(res);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to load settlement batches.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettlements();
  }, [fetchSettlements]);

  useWebSocket(ADMIN_SETTLEMENT_EVENTS, () => {
    fetchSettlements(true);
  });

  const handleCreateBatch = async () => {
    setCreating(true);
    try {
      const res = await adminService.createSettlementBatch(targetMerchant);
      setConfirmOpen(false);
      setTargetMerchant(null);
      setBanner({ type: 'success', message: res.detail });
      fetchSettlements();
    } catch (err) {
      setConfirmOpen(false);
      setTargetMerchant(null);
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to create settlement batch.'),
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <PortalLayout
      title="Settlement Batch Management"
      subtitle="Group unsettled LEDGER_POSTED transactions into SETTLEMENT_SIMULATED_ONLY batches"
      navItems={adminNavItems}
    >
      <ToastBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'success', message: '' })}
      />

      {loading && !data ? (
        <LoadingSpinner label="Loading settlement queue..." />
      ) : data ? (
        <div className="space-y-6">
          {/* Eligible Queue Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Eligible Unsettled Transactions
                </h2>
                <p className="text-xs text-slate-500">
                  Only LEDGER_POSTED transactions not yet included in any settlement batch (Simulation only — no actual bank transfers)
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={fetchSettlements}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
                <button
                  type="button"
                  disabled={data.total_eligible_transactions === 0}
                  onClick={() => {
                    setTargetMerchant(null);
                    setConfirmOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5" />
                  Create Settlement Batch (All Eligible)
                </button>
              </div>
            </div>

            {data.eligible_summary.length === 0 ? (
              <EmptyState
                title="No unsettled eligible transactions"
                description="All LEDGER_POSTED transactions have already been included in settlement batches."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3">Merchant</th>
                      <th className="px-6 py-3">Merchant ID</th>
                      <th className="px-6 py-3 text-center">Eligible Transactions</th>
                      <th className="px-6 py-3 text-right">Eligible Amount</th>
                      <th className="px-6 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.eligible_summary.map((item) => (
                      <tr key={item.merchant_id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-medium text-slate-900">{item.merchant_name}</td>
                        <td className="px-6 py-3.5 font-mono text-xs text-slate-600">{item.merchant_id}</td>
                        <td className="px-6 py-3.5 text-center font-semibold text-slate-700">
                          {item.transaction_count}
                        </td>
                        <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                          {formatCurrency(item.eligible_amount, 'LRD')}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetMerchant(item.merchant_id);
                              setConfirmOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                          >
                            <Landmark className="w-3.5 h-3.5" />
                            Settle Merchant
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Settlement Batch History */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Settlement Batch History</h2>
              <p className="text-xs text-slate-500">
                All generated settlement batches across merchants
              </p>
            </div>

            {data.batches.length === 0 ? (
              <EmptyState title="No settlement batches created yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3">Batch Reference</th>
                      <th className="px-6 py-3">Merchant</th>
                      <th className="px-6 py-3 text-center">Txns</th>
                      <th className="px-6 py-3 text-right">Total Amount</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Created At</th>
                      <th className="px-6 py-3 text-right">Transactions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.batches.map((batch) => (
                      <tr key={batch.batch_reference} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-800">
                          {batch.batch_reference}
                        </td>
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-slate-900">{batch.merchant_name}</p>
                          <p className="text-xs font-mono text-slate-500">{batch.merchant_id}</p>
                        </td>
                        <td className="px-6 py-3.5 text-center font-semibold text-slate-700">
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
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedBatch(batch)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect ({batch.transaction_count})
                          </button>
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

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Simulated Settlement Batch"
        confirmLabel="Create Settlement Batch"
        loading={creating}
        message={
          targetMerchant
            ? `Create a simulated settlement batch for merchant ${targetMerchant}?\n\nAll unsettled LEDGER_POSTED transactions for this merchant will be grouped into a SETTLEMENT_SIMULATED_ONLY batch and deducted from outstanding payable balance.`
            : `Create simulated settlement batches for ALL eligible merchants?\n\nEligible transactions: ${data?.total_eligible_transactions || 0}\nTotal eligible amount: ${formatCurrency(
                data?.total_eligible_amount || 0,
                'LRD'
              )}\n\nStatus will be set to SETTLEMENT_SIMULATED_ONLY (no live bank transfer).`
        }
        onConfirm={handleCreateBatch}
        onCancel={() => {
          setConfirmOpen(false);
          setTargetMerchant(null);
        }}
      />

      {/* Batch Included Transactions Modal */}
      {selectedBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-2xl w-full max-h-[85vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Batch {selectedBatch.batch_reference}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedBatch.merchant_name} ({selectedBatch.merchant_id}) •{' '}
                  {formatCurrency(selectedBatch.total_amount, 'LRD')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBatch(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Transaction ID</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedBatch.included_transactions.map((t) => (
                    <tr key={t.transaction_id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">
                        {t.transaction_id}
                      </td>
                      <td className="px-4 py-2.5">{t.customer_name}</td>
                      <td className="px-4 py-2.5">{t.category}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {formatCurrency(t.amount, 'LRD')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}

