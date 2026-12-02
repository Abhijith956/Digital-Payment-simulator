import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import StatusBadge from '../../components/StatusBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import ToastBanner from '../../components/ToastBanner';
import { customerService } from '../../services/customerService';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { customerNavItems } from './customerNav';

const CUSTOMER_TXN_EVENTS = [
  'transaction.created',
  'transaction.updated',
  'payment.success',
  'payment.failed',
  'transaction.settlement_updated',
];

export default function CustomerTransactions() {
  const [transactions, setTransactions] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTransactions = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = { page };
        if (statusFilter) params.status = statusFilter;
        if (categoryFilter) params.category = categoryFilter;
        if (search.trim()) params.search = search.trim();
        const data = await customerService.getTransactions(params);
        setTransactions(data.results || []);
        setCount(data.count || 0);
        setError('');
      } catch (err) {
        setError(extractErrorMessage(err, 'Failed to load transaction history.'));
      } finally {
        setLoading(false);
      }
    },
    [page, statusFilter, categoryFilter, search]
  );

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  useWebSocket(CUSTOMER_TXN_EVENTS, () => {
    fetchTransactions(true);
  });

  const totalPages = Math.max(1, Math.ceil(count / 10));

  return (
    <PortalLayout
      title="Customer Transaction History"
      subtitle="Track payment statuses across PROVIDER_PENDING, LEDGER_POSTED, and FAILED"
      navItems={customerNavItems}
    >
      <ToastBanner type="error" message={error} onClose={() => setError('')} />

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search ID or merchant..."
                className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="PROVIDER_PENDING">PROVIDER_PENDING</option>
              <option value="LEDGER_POSTED">LEDGER_POSTED</option>
              <option value="FAILED">FAILED</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setPage(1);
                setCategoryFilter(e.target.value);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Categories</option>
              <option value="Food">Food</option>
              <option value="Water">Water</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => fetchTransactions()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {loading && transactions.length === 0 ? (
          <LoadingSpinner label="Loading transactions..." />
        ) : transactions.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Adjust your filters or initiate a new payment."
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
                {transactions.map((txn) => (
                  <tr key={txn.transaction_id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-800">
                      {txn.transaction_id}
                    </td>
                    <td className="px-6 py-3.5 font-medium text-slate-900">{txn.merchant_name}</td>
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

        {/* Pagination */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing page {page} of {totalPages} ({count} total)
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

