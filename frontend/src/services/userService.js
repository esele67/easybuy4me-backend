import api from "./api";

const userService = {
  getUsers: async () => {
    const response = await api.get("/users");
    return response.data;
  },

  createUser: async (userData) => {
    const response = await api.post("/users", userData);
    return response.data;
  },

  updateUserRole: async (userId, role) => {
    const response = await api.patch(`/users/${userId}/role`, { role });
    return response.data;
  },

  updateUserStatus: async (userId, status) => {
    const response = await api.patch(`/users/${userId}/status`, { status });
    return response.data;
  },

  // The signed-in user's own picture (every role).
  uploadProfilePicture: async (file) => {
    const form = new FormData();
    form.append("picture", file);

    // Longer than the default timeout, for slow mobile connections.
    const response = await api.put("/users/me/profile-picture", form, {
      timeout: 120000,
    });
    return response.data;
  },

  removeProfilePicture: async () => {
    const response = await api.delete("/users/me/profile-picture");
    return response.data;
  },
};

export default userService;