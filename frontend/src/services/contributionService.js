import api from "./api";

const contributionService = {
  getPendingContributions: async (params = {}) => {
    const response = await api.get("/contributions/pending", { params });
    return response.data;
  },

  getApprovedContributions: async (params = {}) => {
    const response = await api.get("/contributions/approved", { params });
    return response.data;
  },

  // Paystack payments in one status (failed, abandoned, ...).
  getPaystackTransactions: async (params = {}) => {
    const response = await api.get("/contributions/paystack-transactions", {
      params,
    });
    return response.data;
  },

  // Only for HISTORICAL manual payments. The backend refuses Paystack payments.
  verifyContribution: async (id) => {
    const response = await api.patch(`/contributions/${id}/verify`);
    return response.data;
  },

  rejectContribution: async (id, rejection_reason) => {
    const response = await api.patch(`/contributions/${id}/reject`, {
      rejection_reason,
    });
    return response.data;
  },
};

export default contributionService;