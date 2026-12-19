import api from "./api";

const send = async (request) => (await request).data;

const reviewService = {
  updateGroup: (id, data) => send(api.patch(`/purchasing-groups/${id}`, data)),
  requestExtension: (id, data) => send(api.post(`/purchasing-groups/${id}/extensions`, data)),
  getExtensions: () => send(api.get("/purchasing-groups/extensions")),
  decideExtension: (requestId, data) =>
    send(api.patch(`/purchasing-groups/extensions/${requestId}`, data)),
  getPickupLocation: () => send(api.get("/purchasing-groups/pickup-location")),
  setPickupLocation: (pickup_location) =>
    send(api.put("/purchasing-groups/pickup-location", { pickup_location })),
  getNotifications: () => send(api.get("/notifications")),
  markNotificationsRead: () => send(api.patch("/notifications/read")),
  getPendingReviews: () => send(api.get("/purchasing-groups/reviews")),
  reviewGroup: (id, decision, note) =>
    send(api.post(`/purchasing-groups/${id}/review`, { decision, note })),
  resubmitGroup: (id) => send(api.post(`/purchasing-groups/${id}/resubmit`)),
  enforceDeadline: (id) => send(api.post(`/purchasing-groups/${id}/enforce-deadline`)),
  setPaymentDeadline: (id, payment_deadline) =>
    send(api.patch(`/purchasing-groups/${id}/payment-deadline`, { payment_deadline })),
  getPendingRefunds: () => send(api.get("/contributions/refunds")),
  confirmRefund: (id, data) => send(api.patch(`/contributions/refunds/${id}/confirm`, data)),
};

export default reviewService;