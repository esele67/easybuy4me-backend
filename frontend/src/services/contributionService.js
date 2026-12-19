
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
