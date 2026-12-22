import api from "./api";

const data = async (request) => (await request).data;
const base = "/group-leader";

const groupLeaderService = {
  getDashboard: () => data(api.get(`${base}/dashboard`)),
  getRules: () => data(api.get(`${base}/rules`)),
  saveRules: (rules) => data(api.put(`${base}/rules`, rules)),
  getProducts: () => data(api.get(`${base}/products`)),
  setGroupPrice: (productId, price) =>
    data(api.put(`${base}/products/${productId}/group-price`, { price })),

  // view: "" (overview), "members", "withdrawals", "orders" or "activity"
  getGroup: (groupId, view = "") =>
    data(api.get(`${base}/groups/${groupId}${view ? `/${view}` : ""}`)),
  invite: (groupId, withdrawalId, contact) =>
    data(api.post(`${base}/groups/${groupId}/withdrawals/${withdrawalId}/invite`, contact)),

  getTerms: (groupId) => data(api.get(`${base}/groups/${groupId}/terms`)),
  acceptTerms: (groupId, version) =>
    data(api.post(`${base}/groups/${groupId}/terms/accept`, { version })),

  getRequests: () => data(api.get(`${base}/requests`)),
  approveRequest: (groupId, decision) =>
    data(api.post(`${base}/requests/${groupId}/approve`, decision)),
  rejectRequest: (groupId, note) =>
    data(api.post(`${base}/requests/${groupId}/reject`, { note })),

  createGroup: (group) => data(api.post("/purchasing-groups", group)),
};

export default groupLeaderService;
