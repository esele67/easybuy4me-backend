import axios from "axios";
import tokenStorage from "./tokenStorage";

// No default Content-Type: axios sets it correctly for JSON and FormData
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 30000,
});

let refreshHandler = null;
let refreshPromise = null;

export const setRefreshHandler = (handler) => {
  refreshHandler = handler;
};

api.interceptors.request.use(
  (config) => {
    const token = tokenStorage.get("accessToken") || tokenStorage.get("token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
      const isAuthAction = /(login|register|refresh|logout|google)/i.test(
      original?.url || ""
    );

    if (
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !isAuthAction &&
      refreshHandler &&
      tokenStorage.get("refreshToken")
    ) {
      original._retried = true;

      // Many failed requests share a single refresh call
      refreshPromise ||= refreshHandler().finally(() => {
        refreshPromise = null;
      });

      if (await refreshPromise) {
        return api(original);
      }
    }

    if (error.response) {
      console.error(
        "API Error:",
        error.response.data?.message || error.response.statusText
      );
    } else if (error.request) {
      console.error("Network Error: No response received from server.");
    } else {
      console.error("Request Error:", error.message);
    }

    return Promise.reject(error);
  }
);

export default api;