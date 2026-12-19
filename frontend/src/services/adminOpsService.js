import api from "./api";

const send = async (request) => (await request).data;

const adminOpsService = {
  cancelOrder: (id, data) => send(api.post(`/orders/${id}/cancel`, data)),
  rescheduleOrder: (id, expected_delivery_date) =>
    send(api.patch(`/orders/${id}/schedule`, { expected_delivery_date })),
  refundFee: (id, reference) => send(api.patch(`/orders/${id}/fee-refund`, { reference })),
  getGroups: () => send(api.get("/reconciliations/groups")),
  preview: (id) => send(api.get(`/reconciliations/groups/${id}/preview`)),
  finalize: (id, notes) => send(api.post(`/reconciliations/groups/${id}/finalize`, { notes })),
  getHistory: (id) => send(api.get(`/reconciliations/groups/${id}/history`)),
};

export default adminOpsService;