import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, ShieldCheck, Store, User, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getHomePathForRole } from '../components/ProtectedRoute';
import { extractErrorMessage } from '../utils/format';

const ROLE_TABS = [
  {
    role: 'CUSTOMER',
    label: 'Customer',
    icon: Wallet,
    identifierLabel: 'Mobile Number',
    identifierPlaceholder: '+231770000001',
    secretLabel: '4-Digit PIN',
    secretPlaceholder: '1234',
    demoIdentifier: '+231770000001',
    demoSecret: '1234',
  },
  {
    role: 'MERCHANT',
    label: 'Merchant',
    icon: Store,
    identifierLabel: 'Merchant ID',
    identifierPlaceholder: 'mer_demo_001',
    secretLabel: 'Merchant PIN',
    secretPlaceholder: '1234',
    demoIdentifier: 'mer_demo_001',
    demoSecret: '1234',
  },
  {
    role: 'ADMIN',
    label: 'Admin / Ops',
    icon: User,
    identifierLabel: 'Username',
    identifierPlaceholder: 'admin',
    secretLabel: 'Password',
    secretPlaceholder: 'admin123',
    demoIdentifier: 'admin',
    demoSecret: 'admin123',
  },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState('CUSTOMER');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  const activeTab = ROLE_TABS.find((t) => t.role === selectedRole);

  const handleRoleSwitch = (role) => {
    setSelectedRole(role);
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setError('');
  };

  const fillDemo = () => {
    setIdentifier(activeTab.demoIdentifier);
    setPassword(activeTab.demoSecret);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError(`Please enter ${activeTab.identifierLabel.toLowerCase()} and ${activeTab.secretLabel.toLowerCase()}.`);
      return;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await login({
        role: selectedRole,
        identifier: identifier.trim(),
        password,
      });
      navigate(getHomePathForRole(loggedInUser.role), { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid login credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <div className="mx-auto w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center shadow-sm">
          <ShieldCheck className="w-7 h-7 text-blue-400" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900 tracking-tight">
          LiberiaPay Simulator
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Digital Wallet, Double-Entry Ledger & Settlement Platform
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Role selector tabs */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50">
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.role === selectedRole;
              return (
                <button
                  key={tab.role}
                  type="button"
                  onClick={() => handleRoleSwitch(tab.role)}
                  className={`py-3.5 px-2 flex flex-col items-center gap-1 text-xs font-semibold border-b-2 transition-colors ${
                    isActive
                      ? 'border-blue-600 text-blue-700 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                {activeTab.identifierLabel}
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={activeTab.identifierPlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                {activeTab.secretLabel}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={activeTab.secretPlaceholder}
                  className="w-full rounded-lg border border-slate-300 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? `Hide ${activeTab.secretLabel}` : `Show ${activeTab.secretLabel}`}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : `Sign in as ${activeTab.label}`}
            </button>

            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3.5 py-2.5 border border-slate-200">
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-slate-800 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                    Demo {activeTab.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px]">
                    {activeTab.demoIdentifier} / {activeTab.demoSecret}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fillDemo}
                  className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md border border-blue-200 transition-colors"
                >
                  Use Demo
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

