import api from "./api";

const authService = {
  register: async (userData) => {
    const response = await api.post("/auth/register", userData);
    return response.data;
  },

  login: async (credentials) => {
    const response = await api.post("/auth/login", credentials);
    return response.data;
  },

  googleAuth: async (credential) => {
    const response = await api.post("/auth/google", { credential });
    return response.data;
  },

  getMyProfile: async () => {
    const response = await api.get("/auth/me/profile");
    return response.data;
  },

  updateMyProfile: async (changes) => {
    const response = await api.patch("/auth/me/profile", changes);
    return response.data;
  },

  updateMyPhone: async (phone) => {
    const response = await api.patch("/auth/me/phone", { phone });
    return response.data;
  },

  forgotPassword: async (email) => {
    const response = await api.post("/auth/forgot-password", { email });
    return response.data;
  },

  validateResetToken: async (token) => {
    const response = await api.post("/auth/reset-password/validate", { token });
    return response.data;
  },

  resetPassword: async (token, password) => {
    const response = await api.post("/auth/reset-password", {
      token,
      password,
    });
    return response.data;
  },

  changePassword: async (currentPassword, newPassword) => {
    const response = await api.post("/auth/change-password", {
      currentPassword,
      newPassword,
    });
    return response.data;
  },

  requestPasswordSetup: async () => {
    const response = await api.post("/auth/password/setup-request");
    return response.data;
  },

  refreshToken: async (refreshToken) => {
    const response = await api.post("/auth/refresh", {
      refreshToken,
    });
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await api.get("/auth/me");
    return response.data;
  },

  logout: async () => {
    const response = await api.post("/auth/logout");
    return response.data;
  },
};

export default authService;