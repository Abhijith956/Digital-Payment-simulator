import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Clock,
  Landmark,
  RefreshCw,
  Store,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import PortalLayout from '../../components/PortalLayout';
import StatCard from '../../components/StatCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import ToastBanner from '../../components/ToastBanner';
import { adminService } from '../../services/adminService';
import { extractErrorMessage, formatCurrency } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { adminNavItems } from './adminNav';

const ADMIN_DASHBOARD_EVENTS = [
  'admin.transaction_created',
  'admin.transaction_updated',
  'admin.payment_processed',
  'admin.ledger_updated',
  'admin.settlement_created',
  'admin.settlement_updated',
  'admin.reconciliation_completed',
];

const STATUS_COLORS = {
  PROVIDER_PENDING: '#f59e0b',
  LEDGER_POSTED: '#10b981',
  FAILED: '#ef4444',
};

const CATEGORY_COLORS = ['#2563eb', '#0ea5e9'];

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await adminService.getDashboard();
      setData(res);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load admin dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useWebSocket(ADMIN_DASHBOARD_EVENTS, () => {
    fetchDashboard(true);
  });

  return (
    <PortalLayout
      title="Operations & Admin Dashboard"
      subtitle="System-wide payment volume, transaction status, merchant payables, and settlement overview"
      navItems={adminNavItems}
    >
      <ToastBanner type="error" message={error} onClose={() => setError('')} />

      {loading && !data ? (
        <LoadingSpinner label="Loading operations analytics..." />
      ) : data ? (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={fetchDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Metrics
            </button>
          </div>

          {/* Primary KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Customers"
              value={data.total_customers}
              subtitle="Registered wallet holders"
              icon={Users}
              accent="blue"
            />
            <StatCard
              title="Total Merchants"
              value={data.total_merchants}
              subtitle="Active POS terminals"
              icon={Store}
              accent="slate"
            />
            <StatCard
              title="Total Payment Volume"
              value={formatCurrency(data.total_payment_volume, data.currency)}
              subtitle={`${data.successful_transactions} LEDGER_POSTED txns`}
              icon={Wallet}
              accent="green"
            />
            <StatCard
              title="Outstanding Payable"
              value={formatCurrency(data.total_merchant_payable_amount, data.currency)}
              subtitle={`Total earned: ${formatCurrency(data.total_merchant_earned_amount, data.currency)}`}
              icon={Landmark}
              accent="amber"
            />
          </div>

          {/* Transaction & Settlement Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Transactions"
              value={data.total_transactions}
              subtitle="All statuses combined"
              icon={Activity}
              accent="blue"
            />
            <StatCard
              title="Successful Transactions"
              value={data.successful_transactions}
              subtitle="LEDGER_POSTED"
              icon={CheckCircle2}
              accent="green"
            />
            <StatCard
              title="Pending Transactions"
              value={data.pending_transactions}
              subtitle="Awaiting callback simulation"
              icon={Clock}
              accent="amber"
            />
            <StatCard
              title="Failed Transactions"
              value={data.failed_transactions}
              subtitle="FAILED (no ledger entries)"
              icon={XCircle}
              accent="rose"
            />
          </div>

          {/* Settlement Summary Banner */}
          <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                Settlement Summary
              </p>
              <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span>
                  Batches Created: <strong>{data.settlement_summary.total_batches}</strong>
                </span>
                <span>
                  Total Simulated Settled:{' '}
                  <strong>{formatCurrency(data.settlement_summary.total_settled_amount, data.currency)}</strong>
                </span>
                <span>
                  Unsettled Eligible:{' '}
                  <strong>
                    {data.settlement_summary.unsettled_eligible_count} txns (
                    {formatCurrency(data.settlement_summary.unsettled_eligible_amount, data.currency)})
                  </strong>
                </span>
              </div>
            </div>
            <div className="flex gap-3">
              <Link
                to="/admin/transactions"
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold border border-slate-700"
              >
                Manage Transactions
              </Link>
              <Link
                to="/admin/settlements"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold"
              >
                Run Settlement
              </Link>
            </div>
          </div>

          {/* Recharts Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Transactions by Status (Count)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.transactions_by_status}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Transactions" radius={[6, 6, 0, 0]}>
                      {data.charts.transactions_by_status.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={STATUS_COLORS[entry.status] || '#2563eb'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Successful Payment Volume by Category (LRD)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.charts.transactions_by_category}
                      dataKey="volume"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      label={(entry) => `${entry.name}: ${entry.volume} LRD`}
                    >
                      {data.charts.transactions_by_category.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => `${Number(v).toLocaleString()} LRD`} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm lg:col-span-2">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Merchant Payable vs Outstanding Balance (LRD)
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.merchant_volume}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => `${Number(v).toLocaleString()} LRD`} />
                    <Legend />
                    <Bar
                      dataKey="payable_balance"
                      name="Total Payable Earned"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="outstanding_payable"
                      name="Outstanding Payable"
                      fill="#f59e0b"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </PortalLayout>
  );
}

