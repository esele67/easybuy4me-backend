
import reconciliationService from "../services/reconciliation.service.js";
import ApiError from "../../../utils/ApiError.js";
import asyncHandler from "../../../utils/asyncHandler.js";

import {
  reconciliationOrderIdSchema,
  finalizeReconciliationSchema,
} from "../validators/reconciliation.validator.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const previewReconciliation = asyncHandler(
  async (req, res) => {
    const { orderId } = validate(
      reconciliationOrderIdSchema,
      req.params
    );

    const data =
      await reconciliationService.previewReconciliation(orderId);

    res.status(200).json({
      success: true,
      message: "Reconciliation preview generated successfully.",
      data,
    });
  }
);

export const finalizeReconciliation = asyncHandler(
  async (req, res) => {
    const { orderId } = validate(
      reconciliationOrderIdSchema,
      req.params
    );

    const { notes } = validate(
      finalizeReconciliationSchema,
      req.body
    );

    const reconciliation =
      await reconciliationService.finalizeReconciliation(
        orderId,
        req.user,
        notes
      );

    res.status(201).json({
      success: true,
      message: "Reconciliation finalized successfully.",
      data: { reconciliation },
    });
  }
);

export const getReconciliationHistory = asyncHandler(
  async (req, res) => {
    const { orderId } = validate(
      reconciliationOrderIdSchema,
      req.params
    );

    const reconciliations =
      await reconciliationService.getReconciliationHistory(orderId);

    res.status(200).json({
      success: true,
      message: "Reconciliation history retrieved successfully.",
      data: { reconciliations },
    });
  }
);
