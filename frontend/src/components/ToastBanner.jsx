import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function ToastBanner({ type = 'success', message, onClose }) {
  if (!message) return null;

  const isError = type === 'error';
  return (
    <div
      className={`mb-5 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        isError
          ? 'bg-rose-50 border-rose-200 text-rose-800'
          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
        ) : (
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
        )}
        <span>{message}</span>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} className="opacity-70 hover:opacity-100">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

