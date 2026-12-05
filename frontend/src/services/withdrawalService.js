
import api from "./api";

const withdrawalService = {
  // Get all withdrawal requests
  async getAll(params = {}) {
    const response = await api.get("/withdrawals", { params });
    return response.data;
  },

  // Get overdue replacement requests
  async getOverdue(params = {}) {
    const response = await api.get("/withdrawals/overdue", { params });
    return response.data;
  },

  // Approve or reject a withdrawal request
  async review(id, decision, decisionNote = "") {
    const response = await api.patch(`/withdrawals/${id}/review`, {
      decision,
      decision_note: decisionNote,
    });

    return response.data;
  },

  // Extend an expired replacement deadline
  async extendDeadline(id, extensionDays, extensionNote = "") {
    const response = await api.patch(`/withdrawals/${id}/extend`, {
      extension_days: Number(extensionDays),
      extension_note: extensionNote,
    });

    return response.data;
  },
};

export default withdrawalService;
