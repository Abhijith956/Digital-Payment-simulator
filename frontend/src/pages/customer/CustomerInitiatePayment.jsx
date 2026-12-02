import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Droplets, Send, Store, Utensils, Wallet } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout';
import ConfirmDialog from '../../components/ConfirmDialog';
import ToastBanner from '../../components/ToastBanner';
import LoadingSpinner from '../../components/LoadingSpinner';
import { customerService } from '../../services/customerService';
import { extractErrorMessage, formatCurrency } from '../../utils/format';
import { useWebSocket } from '../../hooks/useWebSocket';
import { customerNavItems } from './customerNav';

export default function CustomerInitiatePayment() {
  const navigate = useNavigate();

  const [wallet, setWallet] = useState(null);
  const [merchants, setMerchants] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedMerchant, setSelectedMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');

  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [walletData, merchantList] = await Promise.all([
          customerService.getWallet(),
          customerService.getMerchants(),
        ]);
        setWallet(walletData);
        setMerchants(merchantList);
      } catch (err) {
        setFormError(extractErrorMessage(err, 'Failed to load wallet and merchants.'));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  useWebSocket(['wallet.balance_updated'], (evt) => {
    if (evt.data?.balance !== undefined) {
      setWallet((prev) => (prev ? { ...prev, balance: evt.data.balance } : prev));
    }
  });

  const merchantObj = merchants.find((m) => m.merchant_id === selectedMerchant);

  const validateForm = () => {
    if (!selectedMerchant) {
      return 'Please select a merchant.';
    }
    if (!amount.trim()) {
      return 'Payment amount is required.';
    }
    const num = Number(amount);
    if (Number.isNaN(num) || !Number.isFinite(num)) {
      return 'Amount must be a valid number.';
    }
    if (num <= 0) {
      return 'Amount must be greater than zero.';
    }
    if (wallet && num > Number(wallet.balance)) {
      return `Amount exceeds available wallet balance (${formatCurrency(wallet.balance, wallet.currency)}).`;
    }
    if (category !== 'Food' && category !== 'Water') {
      return 'Please select a valid category (Food or Water).';
    }
    return '';
  };

  const handleContinue = (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');
    const err = validateForm();
    if (err) {
      setFormError(err);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmPayment = async () => {
    setSubmitting(true);
    setFormError('');
    try {
      const created = await customerService.initiatePayment({
        merchant: selectedMerchant,
        amount: Number(amount).toFixed(2),
        category,
      });
      setConfirmOpen(false);
      setSuccessMsg(
        `Payment ${created.transaction_id} created with status PROVIDER_PENDING. Your wallet balance (${formatCurrency(
          wallet.balance,
          wallet.currency
        )}) has not been deducted yet.`
      );
      setAmount('');
      setCategory('');
      setSelectedMerchant('');
      // Refresh wallet to confirm balance remains unchanged
      const updatedWallet = await customerService.getWallet();
      setWallet(updatedWallet);
    } catch (err) {
      setConfirmOpen(false);
      setFormError(extractErrorMessage(err, 'Unable to initiate payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalLayout
      title="Initiate Merchant Payment"
      subtitle="Submit a Food or Water payment request (initially PROVIDER_PENDING)"
      navItems={customerNavItems}
    >
      {loading ? (
        <LoadingSpinner label="Loading payment form..." />
      ) : (
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Wallet Balance Summary */}
          {wallet && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Available Balance ({wallet.wallet_id})
                  </p>
                  <p className="text-xl font-bold text-slate-900">
                    {formatCurrency(wallet.balance, wallet.currency)}
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg font-medium">
                Balance deducts only on LEDGER_POSTED
              </span>
            </div>
          )}

          <ToastBanner type="error" message={formError} onClose={() => setFormError('')} />
          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-3">
              <p className="font-medium">{successMsg}</p>
              <button
                type="button"
                onClick={() => navigate('/customer/transactions')}
                className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Track in Transaction History →
              </button>
            </div>
          )}

          {/* Form Card */}
          <form
            onSubmit={handleContinue}
            className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5"
          >
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
                Select Merchant
              </label>
              <div className="relative">
                <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <select
                  value={selectedMerchant}
                  onChange={(e) => setSelectedMerchant(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- Choose a merchant --</option>
                  {merchants.map((m) => (
                    <option key={m.merchant_id} value={m.merchant_id}>
                      {m.name} ({m.merchant_id})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
                Payment Amount (LRD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 100.00"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
                Payment Category
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { value: 'Food', icon: Utensils, desc: 'Food & groceries' },
                  { value: 'Water', icon: Droplets, desc: 'Clean water supply' },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = category === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCategory(opt.value)}
                      className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 ${
                        active
                          ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-lg ${
                          active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{opt.value}</p>
                        <p className="text-xs text-slate-500">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Send className="w-4 h-4" />
                Review & Confirm Payment
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Payment Initiation"
        message={`Please confirm the payment details:\n\n• Merchant: ${merchantObj?.name || selectedMerchant}\n• Amount: ${formatCurrency(amount, 'LRD')}\n• Category: ${category}\n\nThe transaction will be submitted as PROVIDER_PENDING. Your wallet balance will not change until the payment callback succeeds.`}
        confirmLabel="Submit Payment"
        loading={submitting}
        onConfirm={handleConfirmPayment}
        onCancel={() => setConfirmOpen(false)}
      />
    </PortalLayout>
  );
}

