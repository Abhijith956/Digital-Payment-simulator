import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, RefreshCw, Scale, Search } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import ToastBanner from '../../components/ToastBanner';
import { adminService } from '../../services/adminService';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { adminNavItems } from './adminNav';

const ADMIN_LEDGER_EVENTS = ['admin.ledger_updated'];

export default function AdminLedger() {
  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLedger = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = { page };
      if (search.trim()) params.search = search.trim();
      const data = await adminService.getLedgerEntries(params);
      setEntries(data.results || []);
      setCount(data.count || 0);
      setSummary(data.ledger_summary || null);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load ledger entries.'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchLedger();
  }, [fetchLedger]);

  useWebSocket(ADMIN_LEDGER_EVENTS, () => {
    fetchLedger(true);
  });

  const totalPages = Math.max(1, Math.ceil(count / 20));

  return (
    <PortalLayout
      title="Double-Entry Financial Ledger"
      subtitle="Audit every debit and credit posting across customer wallets and merchant payables"
      navItems={adminNavItems}
    >
      <ToastBanner type="error" message={error} onClose={() => setError('')} />

      {summary && (
        <div className="space-y-4 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Total Debit Amount"
              value={formatCurrency(summary.total_debits, 'LRD')}
              subtitle={`${summary.entry_count} total ledger entries`}
              icon={BookOpen}
              accent="blue"
            />
            <StatCard
              title="Total Credit Amount"
              value={formatCurrency(summary.total_credits, 'LRD')}
              subtitle="Matches double-entry credits"
              icon={BookOpen}
              accent="slate"
            />
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Ledger Trial Balance
                </p>
                <div className="mt-2">
                  <StatusBadge status={summary.status} />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Variance: {formatCurrency(summary.difference, 'LRD')}
                </p>
              </div>
              <div
                className={`p-2.5 rounded-lg ${
                  summary.status === 'BALANCED'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                <Scale className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search entry ID, txn ref, account..."
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-72 max-w-full"
            />
          </div>
          <button
            type="button"
            onClick={fetchLedger}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {loading && entries.length === 0 ? (
          <LoadingSpinner label="Loading ledger entries..." />
        ) : entries.length === 0 ? (
          <EmptyState
            title="No ledger entries found"
            description="Only LEDGER_POSTED payments generate double-entry ledger records."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Ledger Entry ID</th>
                  <th className="px-5 py-3">Transaction Ref</th>
                  <th className="px-5 py-3">Account</th>
                  <th className="px-5 py-3 text-right">Debit</th>
                  <th className="px-5 py-3 text-right">Credit</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Date & Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {entries.map((entry) => (
                  <tr key={entry.entry_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {entry.entry_id}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-blue-700 whitespace-nowrap">
                      {entry.transaction_reference}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {entry.account}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {Number(entry.debit_amount) > 0 ? formatCurrency(entry.debit_amount, 'LRD') : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {Number(entry.credit_amount) > 0 ? formatCurrency(entry.credit_amount, 'LRD') : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs">
                      {entry.description}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(entry.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {page} of {totalPages} ({count} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}

