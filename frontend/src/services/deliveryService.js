import api from "./api";

const deliveryService = {
  getDeliveries: async (params = {}) => {
    const response = await api.get("/deliveries", { params });
    return response.data;
  },

  getDelivery: async (deliveryId) => {
    const response = await api.get(`/deliveries/${deliveryId}`);
    return response.data;
  },

  recordGoodsReceived: async (deliveryId, payload) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/goods-received`,
      payload
    );
    return response.data;
  },

  recordAdjustment: async (deliveryId, payload) => {
    const response = await api.post(
      `/deliveries/${deliveryId}/adjustments`,
      payload
    );
    return response.data;
  },

  recordMemberRefund: async (deliveryId, adjustmentId, payload) => {
    const response = await api.post(
      `/deliveries/${deliveryId}/adjustments/${adjustmentId}/member-refunds`,
      payload
    );
    return response.data;
  },

  updateDeliveryFee: async (deliveryId, payload) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/fee`,
      payload
    );
    return response.data;
  },

  confirmDeliveryFee: async (deliveryId, payload) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/fee/confirm`,
      payload
    );
    return response.data;
  },

  assignDeliveryAgent: async (deliveryId, payload) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/agent`,
      payload
    );
    return response.data;
  },

  updateDeliveryStatus: async (deliveryId, payload) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/status`,
      payload
    );
    return response.data;
  },

  resolveIssue: async (deliveryId, payload) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/issue/resolve`,
      payload
    );
    return response.data;
  },

  getUsers: async (params = {}) => {
    const response = await api.get("/users", { params });
    return response.data;
  },
};

export default deliveryService;

