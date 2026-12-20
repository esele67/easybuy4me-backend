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

  // Member: open places that can be taken over. Optionally for one product.
  async getVacancies(params = {}) {
    const response = await api.get("/withdrawals/replacement-vacancies", {
      params,
    });
    return response.data;
  },

  // Member: take over a place. The id comes from getVacancies(). The backend
  // requires the member's explicit acceptance of the group terms.
  async joinAsReplacement(withdrawalId, termsAccepted) {
    const response = await api.post(
      `/withdrawals/${withdrawalId}/replacement/join`,
      { terms_accepted: termsAccepted === true }
    );
    return response.data;
  },
};

export default withdrawalService;