import api from "./api";

const send = async (request) => (await request).data;
const base = "/withdrawal-resolutions";

const resolutionService = {
  getMyOverview: () => send(api.get("/withdrawals/overview")),
  getForLeader: (groupId) => send(api.get(`${base}/group/${groupId}`)),
  submit: (data) => send(api.post(base, data)),
  reply: (id, message) => send(api.post(`${base}/${id}/reply`, { message })),
  finalize: (id) => send(api.post(`${base}/${id}/finalize`)),
  list: (status) => send(api.get(base, { params: status ? { status } : {} })),
  get: (id) => send(api.get(`${base}/${id}`)),
  review: (id, data) => send(api.post(`${base}/${id}/review`, data)),
  refund: (id, data) => send(api.post(`${base}/${id}/refund`, data)),
  approveReduction: (id) => send(api.post(`${base}/${id}/approve-reduction`)),
};

export default resolutionService;