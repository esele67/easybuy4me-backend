import api from "./api";

const purchasingGroupService = {
  getGroups: async (params = {}) => {
    const response = await api.get("/purchasing-groups", { params });
    return response.data;
  },

  getGroup: async (groupId) => {
    const response = await api.get(`/purchasing-groups/${groupId}`);
    return response.data;
  },

  createGroup: async (groupData) => {
    const response = await api.post("/purchasing-groups", groupData);
    return response.data;
  },

  getGroupMembers: async (groupId) => {
    const response = await api.get(`/group-members/groups/${groupId}`);
    return response.data;
  },

  getGroupContributions: async (groupId, params = {}) => {
    const response = await api.get(`/contributions/groups/${groupId}`, {
      params,
    });
    return response.data;
  },

  cancelGroup: async (groupId, reason) => {
    const response = await api.patch(`/purchasing-groups/${groupId}/cancel`, {
      reason,
    });
    return response.data;
  },
};

export default purchasingGroupService;