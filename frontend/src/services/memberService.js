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

  // termsVersion is the version of the group terms the member just read.
  joinGroup: async (groupId, quantity, termsVersion) => {
    const response = await api.post(
      `/group-members/groups/${groupId}/join`,
      {
        quantity,
        terms_accepted: true,
        ...(termsVersion && { terms_version: termsVersion }),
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

  // Paystack is the only way to pay. This only STARTS a payment: nothing is
  // confirmed until the backend has verified the transaction with Paystack.
  initiatePaystackPayment: async (membershipId, paymentData) => {
    const response = await api.post(
      `/contributions/memberships/${membershipId}/paystack`,
      paymentData
    );
    return response.data;
  },

  // Asks the backend to check the payment with Paystack and report its state.
  getPaystackStatus: async (reference) => {
    const response = await api.get(
      `/contributions/paystack/status/${encodeURIComponent(reference)}`
    );

    if (response.data?.data?.status === "confirmed") {
      standingCache.clear();
    }

    return response.data;
  },

  cancelPaystackPayment: async (contributionId) => {
    const response = await api.post(
      `/contributions/${contributionId}/cancel-payment`
    );

    if (response.data?.data?.status === "confirmed") {
      standingCache.clear();
    }

    return response.data;
  },

  getReceipt: async (contributionId) => {
    const response = await api.get(`/contributions/${contributionId}/receipt`);
    return response.data;
  },

  downloadReceiptPdf: async (contributionId) => {
    const response = await api.get(
      `/contributions/${contributionId}/receipt/pdf`,
      { responseType: "blob" }
    );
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

  // Delivery fee. Like group payments, this only STARTS checkout: the backend
  // marks it paid after verifying with Paystack.
  payDeliveryFee: async (deliveryId) => {
    const response = await api.post(`/deliveries/${deliveryId}/fee/pay`);
    return response.data;
  },

  getDeliveryFeeStatus: async (reference) => {
    const response = await api.get(
      `/deliveries/fee-payments/${encodeURIComponent(reference)}`
    );
    return response.data;
  },

  confirmDeliveryReceipt: async (deliveryId) => {
    const response = await api.post(`/deliveries/${deliveryId}/receipt`);
    return response.data;
  },

  reportDeliveryIssue: async (deliveryId, description) => {
    const response = await api.post(`/deliveries/${deliveryId}/issue`, {
      description,
    });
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
