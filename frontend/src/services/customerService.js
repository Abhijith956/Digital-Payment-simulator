import api from './api';

export const customerService = {
  async getDashboard() {
    const { data } = await api.get('/customer/dashboard/');
    return data;
  },
  async getWallet() {
    const { data } = await api.get('/customer/wallet/');
    return data;
  },
  async getMerchants() {
    const { data } = await api.get('/customer/merchants/');
    return data;
  },
  async initiatePayment(payload) {
    const { data } = await api.post('/customer/payments/initiate/', payload);
    return data;
  },
  async getTransactions(params = {}) {
    const { data } = await api.get('/customer/transactions/', { params });
    return data;
  },
  async getTransactionDetail(transactionId) {
    const { data } = await api.get(`/customer/transactions/${transactionId}/`);
    return data;
  },
};

