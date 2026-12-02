import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, RefreshCw, Search, X, XCircle } from 'lucide-react';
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

const ADMIN_TXN_EVENTS = [
  'admin.transaction_created',
  'admin.transaction_updated',
  'admin.payment_processed',
  'admin.settlement_created',
];

export default function AdminTransactions() {
  const [transactions, setTransactions] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [banner, setBanner] = useState({ type: 'success', message: '' });
  const [confirmState, setConfirmState] = useState({ open: false, action: null, txn: null });
  const [actionLoading, setActionLoading] = useState(false);

  const [detailTxn, setDetailTxn] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchTransactions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = { page };
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (search.trim()) params.search = search.trim();
      const data = await adminService.getTransactions(params);
      setTransactions(data.results || []);
      setCount(data.count || 0);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to fetch transactions.'),
      });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, categoryFilter, search]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  useWebSocket(ADMIN_TXN_EVENTS, (evt) => {
    fetchTransactions(true);
    if (
      detailTxn?.transaction_id &&
      evt.data?.transaction_id === detailTxn.transaction_id
    ) {
      adminService
        .getTransactionDetail(detailTxn.transaction_id)
        .then(setDetailTxn)
        .catch(() => {});
    }
  });

  const openDetail = async (txnId) => {
    setDetailLoading(true);
    setDetailTxn({ transaction_id: txnId });
    try {
      const data = await adminService.getTransactionDetail(txnId);
      setDetailTxn(data);
    } catch (err) {
      setDetailTxn(null);
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to load transaction details.'),
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSimulateConfirm = async () => {
    if (!confirmState.txn || !confirmState.action) return;
    setActionLoading(true);
    try {
      const txnId = confirmState.txn.transaction_id;
      if (confirmState.action === 'SUCCESS') {
        await adminService.simulateSuccess(txnId);
        setBanner({
          type: 'success',
          message: `Transaction ${txnId} settled as LEDGER_POSTED. Customer wallet debited, merchant payable credited, and double-entry ledger entries posted.`,
        });
      } else {
        await adminService.simulateFailure(txnId);
        setBanner({
          type: 'success',
          message: `Transaction ${txnId} marked as FAILED. No wallet deduction or ledger postings occurred.`,
        });
      }
      setConfirmState({ open: false, action: null, txn: null });
      fetchTransactions();
    } catch (err) {
      setConfirmState({ open: false, action: null, txn: null });
      setBanner({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to process transaction simulation.'),
      });
    } finally {
      setActionLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(count / 10));

  return (
    <PortalLayout
      title="Transaction Management & Callback Simulator"
      subtitle="Inspect all transactions and simulate provider callbacks for PROVIDER_PENDING payments"
      navItems={adminNavItems}
    >
      <ToastBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'success', message: '' })}
      />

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
                placeholder="Search ID, customer, merchant..."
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
            onClick={fetchTransactions}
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
            title="No transactions found"
            description="Try clearing your search or status filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Transaction ID</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Merchant</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {transactions.map((txn) => (
                  <tr key={txn.transaction_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-800">
                      {txn.transaction_id}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{txn.customer_name}</p>
                      <p className="text-xs text-slate-500">{txn.customer_mobile}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{txn.merchant_name}</p>
                      <p className="text-xs font-mono text-slate-500">{txn.merchant_id}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{txn.category}</td>
                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(txn.amount, txn.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(txn.created_at)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={txn.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {txn.status === 'PROVIDER_PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({ open: true, action: 'SUCCESS', txn })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Simulate Success
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({ open: true, action: 'FAILURE', txn })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Simulate Failure
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openDetail(txn.transaction_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Details
                        </button>
                      </div>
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

      {/* Confirmation Dialog for Callback Simulation */}
      <ConfirmDialog
        open={confirmState.open}
        title={
          confirmState.action === 'SUCCESS'
            ? 'Confirm Payment Callback SUCCESS'
            : 'Confirm Payment Callback FAILURE'
        }
        confirmLabel={
          confirmState.action === 'SUCCESS' ? 'Simulate Success' : 'Simulate Failure'
        }
        confirmVariant={confirmState.action === 'SUCCESS' ? 'success' : 'danger'}
        loading={actionLoading}
        message={
          confirmState.txn
            ? confirmState.action === 'SUCCESS'
              ? `Process SUCCESS for ${confirmState.txn.transaction_id}?\n\n• Customer: ${confirmState.txn.customer_name}\n• Merchant: ${confirmState.txn.merchant_name}\n• Amount: ${formatCurrency(
                  confirmState.txn.amount,
                  confirmState.txn.currency
                )}\n\nThis will deduct the customer wallet, credit merchant payable, set status to LEDGER_POSTED, and create balanced double-entry ledger records.`
              : `Process FAILURE for ${confirmState.txn.transaction_id}?\n\n• Amount: ${formatCurrency(
                  confirmState.txn.amount,
                  confirmState.txn.currency
                )}\n\nStatus will change to FAILED. Customer wallet balance, merchant payable balance, and ledger will remain untouched.`
            : ''
        }
        onConfirm={handleSimulateConfirm}
        onCancel={() => setConfirmState({ open: false, action: null, txn: null })}
      />

      {/* Transaction Detail Modal */}
      {detailTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-2xl w-full max-h-[85vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h3 className="text-base font-bold text-slate-900">Transaction Details</h3>
                <p className="text-xs font-mono text-slate-500">{detailTxn.transaction_id}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTxn(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              {detailLoading ? (
                <LoadingSpinner label="Loading transaction details..." />
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Customer</p>
                      <p className="font-semibold text-slate-900">{detailTxn.customer_name}</p>
                      <p className="text-xs text-slate-500">{detailTxn.customer_mobile}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Merchant</p>
                      <p className="font-semibold text-slate-900">{detailTxn.merchant_name}</p>
                      <p className="text-xs font-mono text-slate-500">{detailTxn.merchant_id}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Amount & Category</p>
                      <p className="font-semibold text-slate-900">
                        {formatCurrency(detailTxn.amount, detailTxn.currency)} ({detailTxn.category})
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Status</p>
                      <div className="mt-1">
                        <StatusBadge status={detailTxn.status} />
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Settlement Batch</p>
                      <p className="font-mono text-xs font-semibold text-slate-800">
                        {detailTxn.settlement_batch_reference || 'Not yet settled'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Created At</p>
                      <p className="text-xs text-slate-700">{formatDateTime(detailTxn.created_at)}</p>
                    </div>
                  </div>

                  {detailTxn.failure_reason && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      <strong>Failure Reason:</strong> {detailTxn.failure_reason}
                    </div>
                  )}

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                      Linked Ledger Entries
                    </h4>
                    {!detailTxn.ledger_entries || detailTxn.ledger_entries.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                        No ledger entries posted for this transaction.
                      </p>
                    ) : (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Account</th>
                              <th className="px-3 py-2 text-right">Debit</th>
                              <th className="px-3 py-2 text-right">Credit</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detailTxn.ledger_entries.map((entry) => (
                              <tr key={entry.entry_id}>
                                <td className="px-3 py-2 font-mono">{entry.account}</td>
                                <td className="px-3 py-2 text-right">{formatCurrency(entry.debit_amount)}</td>
                                <td className="px-3 py-2 text-right">{formatCurrency(entry.credit_amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}

