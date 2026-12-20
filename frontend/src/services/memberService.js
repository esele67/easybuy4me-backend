// services/memberService.js
import api from "./api";
import { standingCache } from "../utils/standingCache";

const memberService = {
  // Products
  getProducts: async (params = {}) => {
    const response = await api.get("/products", { params });
    return response.data;
  },

  getProduct: async (productId) => {
    const response = await api.get(`/products/${productId}`);
    return response.data;
  },

  // Purchasing groups
  getGroups: async (params = {}) => {
    const response = await api.get("/purchasing-groups", { params });
    return response.data;
  },

  getGroup: async (groupId) => {
    const response = await api.get(`/purchasing-groups/${groupId}`);
    return response.data;
  },

  getGroupDetails: async (groupId) => {
    const response = await api.get(`/purchasing-groups/${groupId}/details`);
    return response.data;
  },

  getLedGroups: async () => {
    const response = await api.get("/purchasing-groups/led");
    return response.data;
  },

  joinGroup: async (groupId, quantity) => {
    const response = await api.post(
      `/group-members/groups/${groupId}/join`,
      {
        quantity,
        terms_accepted: true,
      }
    );
    standingCache.clear();
    return response.data;
  },

  getMyMemberships: async () => {
    const response = await api.get("/group-members/me");
    return response.data;
  },

  // Contributions
  getMyContributions: async (params = {}) => {
    const response = await api.get("/contributions/me", { params });
    return response.data;
  },

  submitContribution: async (membershipId, contributionData) => {
    const response = await api.post(
      `/contributions/memberships/${membershipId}`,
      contributionData
    );
    standingCache.clear();
    return response.data;
  },

  // Deliveries
  getMyDeliveries: async () => {
    const response = await api.get("/deliveries/me");
    return response.data;
  },

  getDelivery: async (deliveryId) => {
    const response = await api.get(`/deliveries/${deliveryId}`);
    return response.data;
  },

  chooseDeliveryMethod: async (deliveryId, deliveryData) => {
    const response = await api.patch(
      `/deliveries/${deliveryId}/method`,
      deliveryData
    );
    return response.data;
  },

  // Withdrawals
  getMyWithdrawals: async (params = {}) => {
    const response = await api.get("/withdrawals/me", { params });
    return response.data;
  },

  requestWithdrawal: async (membershipId, reason = "") => {
    const response = await api.post("/withdrawals", {
      membership_id: membershipId,
      reason,
    });
    standingCache.clear();
    return response.data;
  },

  joinAsReplacement: async (withdrawalId) => {
    const response = await api.post(
      `/withdrawals/${withdrawalId}/replacement/join`,
      { terms_accepted: true }
    );
    standingCache.clear();
    return response.data;
  },
};

export default memberService;