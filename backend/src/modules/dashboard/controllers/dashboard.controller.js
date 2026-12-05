
import asyncHandler from "../../../utils/asyncHandler.js";
import * as dashboardService from "../services/dashboard.service.js";

export const getFinancialPerformance = asyncHandler(
  async (req, res) => {
    const result = await dashboardService.getFinancialPerformance(
      req.query.period || "30d"
    );

    res.json({
      success: true,
      message: "Financial performance retrieved successfully.",
      data: result,
    });
  }
);