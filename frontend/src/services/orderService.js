import api from "./api";

const orderService = {
  getOrders: async (params = {}) => {
    const response = await api.get("/orders", { params });
    return response.data;
  },

  getMyOrders: async (params = {}) => {
    const response = await api.get("/orders/me", { params });
    return response.data;
  },

  placeOrder: async (membershipId, data) => {
    const response = await api.post(`/orders/memberships/${membershipId}`, data);
    return response.data;
  },

  getOrder: async (orderId) => {
    const response = await api.get(`/orders/${orderId}`);
    return response.data;
  },

  updateOrderStatus: async (orderId, status) => {
    const response = await api.patch(`/orders/${orderId}/status`, {
      status,
    });
    return response.data;
  },
};

export default orderService;