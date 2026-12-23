import api from "./api";

const base = "/admin/data-management";
const data = async (request) => (await request).data.data;

export default {
  config: () => data(api.get(`${base}/config`)),
  list: (category, params) => data(api.get(`${base}/${category}`, { params })),
  detail: (category, id) => data(api.get(`${base}/${category}/${id}`)),
  preview: (category, ids) => data(api.post(`${base}/preview-deletion`, { category, ids })),
  remove: (body) => data(api.post(`${base}/delete`, body)),
  archive: (category, id, reason) => data(api.post(`${base}/${category}/${id}/archive`, { reason })),
};