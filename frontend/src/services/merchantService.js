import api from './api';

export const merchantService = {
  async getDashboard() {
    const { data } = await api.get('/merchant/dashboard/');
    return data;
  },
  async getIncomingPayments(params = {}) {
    const { data } = await api.get('/merchant/payments/', { params });
    return data;
  },
  async getBalance() {
    const { data } = await api.get('/merchant/balance/');
    return data;
  },
  async getSettlements() {
    const { data } = await api.get('/merchant/settlements/');
    return data;
  },
};

