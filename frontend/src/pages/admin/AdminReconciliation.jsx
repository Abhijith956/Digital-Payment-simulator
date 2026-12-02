import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckSquare, Play, RefreshCw } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import StatusBadge from '../../components/StatusBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import ToastBanner from '../../components/ToastBanner';
import { adminService } from '../../services/adminService';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { adminNavItems } from './adminNav';

const ADMIN_RECON_EVENTS = ['admin.reconciliation_completed'];

export default function AdminReconciliation() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [banner, setBanner] = useState({ type: 'success', message: '' });

  const fetchReconciliations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await adminService.getReconciliations();
      setRecords(data);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to load reconciliation records.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReconciliations();
  }, [fetchReconciliations]);

  useWebSocket(ADMIN_RECON_EVENTS, () => {
    fetchReconciliations(true);
  });

  const handleRun = async () => {
    setRunning(true);
    setBanner({ type: 'success', message: '' });
    try {
      const created = await adminService.runReconciliation();
      setBanner({
        type: created.status === 'MATCHED' ? 'success' : 'error',
        message:
          created.status === 'MATCHED'
            ? `Reconciliation ${created.reconciliation_reference} completed: MATCHED / BALANCED / SIMULATED_ONLY.`
            : `Reconciliation ${created.reconciliation_reference} detected discrepancies! Review details below.`,
      });
      fetchReconciliations();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to execute reconciliation.'),
      });
    } finally {
      setRunning(false);
    }
  };

  const latest = records[0] || null;

  return (
    <PortalLayout
      title="Financial Reconciliation"
      subtitle="Verify successful transactions, double-entry ledger balance, and simulated settlement batches"
      navItems={adminNavItems}
    >
      <ToastBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'success', message: '' })}
      />

      <div className="space-y-6">
        {/* Action Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Manual Reconciliation Check</h2>
            <p className="text-xs text-slate-500">
              Cross-checks LEDGER_POSTED payments, debit/credit totals, settlement batches, and merchant payables
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={fetchReconciliations}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              disabled={running}
              onClick={handleRun}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Running Reconciliation...' : 'Run Reconciliation'}
            </button>
          </div>
        </div>

        {/* Latest Result Highlight */}
        {loading && records.length === 0 ? (
          <LoadingSpinner label="Loading reconciliation logs..." />
        ) : latest ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Latest Reconciliation Result
                </p>
                <p className="mt-1 text-lg font-bold font-mono text-slate-900">
                  {latest.reconciliation_reference}
                </p>
                <p className="text-xs text-slate-500">{formatDateTime(latest.created_at)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusBadge status={latest.status} />
                <StatusBadge status={latest.ledger_status} />
                <StatusBadge status={latest.settlement_status} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Successful Txns</p>
                <p className="mt-1 font-bold text-slate-900">
                  {latest.details?.successful_transactions_count ?? 0}
                </p>
                <p className="text-xs text-slate-600">
                  {formatCurrency(latest.details?.successful_transactions_volume || 0, 'LRD')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Total Debits / Credits</p>
                <p className="mt-1 font-bold text-slate-900">
                  {formatCurrency(latest.details?.total_debits || 0, 'LRD')}
                </p>
                <p className="text-xs text-slate-600">
                  CR: {formatCurrency(latest.details?.total_credits || 0, 'LRD')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Settlement Batches</p>
                <p className="mt-1 font-bold text-slate-900">
                  {latest.details?.settlement_batches_count ?? 0}
                </p>
                <p className="text-xs text-slate-600">
                  {formatCurrency(latest.details?.total_settled_amount || 0, 'LRD')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Settled / Unsettled Txns</p>
                <p className="mt-1 font-bold text-slate-900">
                  {latest.details?.settled_transactions_count ?? 0} settled
                </p>
                <p className="text-xs text-slate-600">
                  {latest.details?.unsettled_successful_transactions_count ?? 0} unsettled
                </p>
              </div>
            </div>

            {latest.details?.discrepancy_count > 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Discrepancies Detected ({latest.details.discrepancy_count})</span>
                </div>
                <ul className="list-disc pl-5 text-xs text-rose-800 space-y-1">
                  {latest.details.discrepancies.map((d, idx) => (
                    <li key={idx}>
                      <strong>{d.type}:</strong> {d.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-2.5 text-sm text-emerald-800 font-medium">
                <CheckSquare className="w-4 h-4 shrink-0" />
                <span>{latest.details?.summary}</span>
              </div>
            )}
          </div>
        ) : null}

        {/* History Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">Reconciliation History</h3>
            <p className="text-xs text-slate-500">Stored in PostgreSQL with audit timestamps</p>
          </div>

          {records.length === 0 ? (
            <EmptyState
              title="No reconciliation runs yet"
              description="Click 'Run Reconciliation' above to audit the financial state."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-6 py-3">Reference</th>
                    <th className="px-6 py-3">Overall Status</th>
                    <th className="px-6 py-3">Ledger</th>
                    <th className="px-6 py-3">Settlement</th>
                    <th className="px-6 py-3 text-center">Discrepancies</th>
                    <th className="px-6 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {records.map((rec) => (
                    <tr key={rec.reconciliation_reference} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-800">
                        {rec.reconciliation_reference}
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusBadge status={rec.status} />
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusBadge status={rec.ledger_status} />
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusBadge status={rec.settlement_status} />
                      </td>
                      <td className="px-6 py-3.5 text-center font-semibold text-slate-700">
                        {rec.details?.discrepancy_count ?? 0}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-500">
                        {formatDateTime(rec.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}

