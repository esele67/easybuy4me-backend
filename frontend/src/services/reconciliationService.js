
import api from "./api";

const reconciliationService = {
  preview: async (orderId) => {
    const response = await api.get(
      `/reconciliations/orders/${orderId}/preview`
    );
    return response.data;
  },

  finalize: async (orderId, notes = "") => {
    const response = await api.post(
      `/reconciliations/orders/${orderId}/finalize`,
      { notes }
    );
    return response.data;
  },

  getHistory: async (orderId) => {
    const response = await api.get(
      `/reconciliations/orders/${orderId}/history`
    );
    return response.data;
  },
};

export default reconciliationService;
