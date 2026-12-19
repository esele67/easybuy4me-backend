import api from "./api";

const send = async (request) => (await request).data;

const settlementService = {
  getDetail: (id) => send(api.get(`/withdrawals/${id}/detail`)),
  review: (id, data) => send(api.patch(`/withdrawals/${id}/review`, data)),
  listRefunds: (status = "pending") => send(api.get("/contributions/refunds", { params: { status } })),
  getRefund: (id) => send(api.get(`/contributions/refunds/${id}`)),
  confirmRefund: (id, data) => send(api.patch(`/contributions/refunds/${id}/confirm`, data)),
  requestBankDetails: (id, type) =>
    send(api.post(`/contributions/refunds/${id}/request-bank-details`, { type })),
  listOutstanding: () => send(api.get("/contributions/refunds/outstanding")),
  createOutstandingRefund: (withdrawalId) =>
    send(api.post(`/contributions/refunds/outstanding/${withdrawalId}/create`)),
  getBank: () => send(api.get("/withdrawals/bank-details")),
  saveBank: (data) => send(api.put("/withdrawals/bank-details", data)),
};

export default settlementService;