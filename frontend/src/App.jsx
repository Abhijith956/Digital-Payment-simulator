import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { WebSocketProvider } from './context/WebSocketContext';
import ProtectedRoute from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import CustomerDashboard from './pages/customer/CustomerDashboard';
import CustomerInitiatePayment from './pages/customer/CustomerInitiatePayment';
import CustomerTransactions from './pages/customer/CustomerTransactions';
import MerchantDashboard from './pages/merchant/MerchantDashboard';
import MerchantPayments from './pages/merchant/MerchantPayments';
import MerchantSettlements from './pages/merchant/MerchantSettlements';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminTransactions from './pages/admin/AdminTransactions';
import AdminSettlements from './pages/admin/AdminSettlements';
import AdminLedger from './pages/admin/AdminLedger';
import AdminReconciliation from './pages/admin/AdminReconciliation';

export default function App() {
  return (
    <AuthProvider>
      <WebSocketProvider>
        <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Customer Portal */}
          <Route
            path="/customer/dashboard"
            element={
              <ProtectedRoute allowedRoles={['CUSTOMER']}>
                <CustomerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/pay"
            element={
              <ProtectedRoute allowedRoles={['CUSTOMER']}>
                <CustomerInitiatePayment />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/transactions"
            element={
              <ProtectedRoute allowedRoles={['CUSTOMER']}>
                <CustomerTransactions />
              </ProtectedRoute>
            }
          />

          {/* Merchant Portal */}
          <Route
            path="/merchant/dashboard"
            element={
              <ProtectedRoute allowedRoles={['MERCHANT']}>
                <MerchantDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/merchant/payments"
            element={
              <ProtectedRoute allowedRoles={['MERCHANT']}>
                <MerchantPayments />
              </ProtectedRoute>
            }
          />
          <Route
            path="/merchant/settlements"
            element={
              <ProtectedRoute allowedRoles={['MERCHANT']}>
                <MerchantSettlements />
              </ProtectedRoute>
            }
          />

          {/* Admin / Operations Portal */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/transactions"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminTransactions />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/settlements"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminSettlements />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/ledger"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminLedger />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reconciliation"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminReconciliation />
              </ProtectedRoute>
            }
          />

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        </BrowserRouter>
      </WebSocketProvider>
    </AuthProvider>
  );
}

