
import api from "./api";

const dashboardService = {
  getFinancialPerformance: async (period = "30d") => {
    const response = await api.get(
      "/dashboard/financial-performance",
      {
        params: { period },
      }
    );

    return response.data.data;
  },
};

export default dashboardService;