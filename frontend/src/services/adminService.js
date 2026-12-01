import api from './api';

export const adminService = {
  async getDashboard() {
    const { data } = await api.get('/admin/dashboard/');
    return data;
  },
  async getCustomers() {
    const { data } = await api.get('/admin/customers/');
    return data;
  },
  async getMerchants() {
    const { data } = await api.get('/admin/merchants/');
    return data;
  },
  async getTransactions(params = {}) {
    const { data } = await api.get('/admin/transactions/', { params });
    return data;
  },
  async getTransactionDetail(transactionId) {
    const { data } = await api.get(`/admin/transactions/${transactionId}/`);
    return data;
  },
  async simulateSuccess(transactionId) {
    const { data } = await api.post(`/admin/transactions/${transactionId}/simulate-success/`);
    return data;
  },
  async simulateFailure(transactionId, reason = '') {
    const { data } = await api.post(`/admin/transactions/${transactionId}/simulate-failure/`, {
      reason,
    });
    return data;
  },
  async getSettlements() {
    const { data } = await api.get('/admin/settlements/');
    return data;
  },
  async createSettlementBatch(merchantId = null) {
    const { data } = await api.post('/admin/settlements/create-batch/', {
      merchant_id: merchantId,
    });
    return data;
  },
  async getLedgerEntries(params = {}) {
    const { data } = await api.get('/admin/ledger/', { params });
    return data;
  },
  async validateLedger() {
    const { data } = await api.get('/admin/ledger/validate/');
    return data;
  },
  async getReconciliations() {
    const { data } = await api.get('/admin/reconciliation/');
    return data;
  },
  async runReconciliation() {
    const { data } = await api.post('/admin/reconciliation/run/');
    return data;
  },
};

