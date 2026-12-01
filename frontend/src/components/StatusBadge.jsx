import React from 'react';

const STATUS_STYLES = {
  PROVIDER_PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  LEDGER_POSTED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  FAILED: 'bg-rose-50 text-rose-800 border-rose-200',
  SETTLEMENT_SIMULATED_ONLY: 'bg-blue-50 text-blue-800 border-blue-200',
  SIMULATED_ONLY: 'bg-blue-50 text-blue-800 border-blue-200',
  BALANCED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  UNBALANCED: 'bg-rose-50 text-rose-800 border-rose-200',
  MATCHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  DISCREPANCY: 'bg-rose-50 text-rose-800 border-rose-200',
  ACTIVE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  INACTIVE: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${style}`}
    >
      {status}
    </span>
  );
}

