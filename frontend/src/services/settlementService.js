import api from "./api";

const send = async (request) => (await request).data;

const settlementService = {
  getDetail: (id) => send(api.get(`/withdrawals/${id}/detail`)),
  review: (id, data) => send(api.patch(`/withdrawals/${id}/review`, data)),
  listRefunds: (status = "pending") => send(api.get("/contributions/refunds", { params: { status } })),
  confirmRefund: (id, data) => send(api.patch(`/contributions/refunds/${id}/confirm`, data)),
  getBank: () => send(api.get("/withdrawals/bank-details")),
  saveBank: (data) => send(api.put("/withdrawals/bank-details", data)),
};

export default settlementService;