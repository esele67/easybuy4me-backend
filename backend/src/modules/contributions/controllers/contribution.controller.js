import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  initiatePaystackPaymentSchema,
  paystackReferenceSchema,
  contributionIdSchema,
  contributionQuerySchema,
  rejectContributionSchema,
} from "../validators/contribution.validator.js";

import * as contributionService from "../services/contribution.service.js";
import * as paymentService from "../services/payment.service.js";
import { isValidSignature } from "../services/paystack.service.js";
import { buildReceiptPdf } from "../services/receipt-pdf.service.js";
import { evaluateGroupForMembership } from "../../purchasing-groups/services/group-review.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

// Manual payment submissions are closed. Paystack is the only way to pay.
export const submitContribution = asyncHandler(async () => {
  throw new ApiError(
    400,
    "Manual payment submissions are no longer accepted. Please pay online with Paystack."
  );
});

export const initiatePaystackPayment = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, {
    id: req.params.membershipId,
  });

  const data = validate(initiatePaystackPaymentSchema, req.body);

  const result = await paymentService.initiatePaystackPayment(
    id,
    data,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "Payment started. Redirect the member to Paystack to complete it.",
    data: result,
  });
});

export const getPaystackStatus = asyncHandler(async (req, res) => {
  const { reference } = validate(paystackReferenceSchema, req.params);

  const result = await paymentService.getPaystackPaymentStatus(
    reference,
    req.user
  );

  res.json({
    success: true,
    message: "Payment status retrieved successfully.",
    data: result,
  });
});

export const cancelPaystackPayment = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const result = await paymentService.cancelPaystackPayment(id, req.user);

  res.json({
    success: true,
    message: "Payment updated.",
    data: result,
  });
});

export const getReceipt = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const receipt = await paymentService.getReceipt(id, req.user);

  res.json({
    success: true,
    message: "Receipt retrieved successfully.",
    data: { receipt },
  });
});

// The PDF is built on the server from the verified transaction only.
export const downloadReceiptPdf = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const receipt = await paymentService.getReceipt(id, req.user);
  const pdf = await buildReceiptPdf(receipt);

  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${receipt.receipt_number}.pdf"`,
    "Cache-Control": "private, no-store",
  });
  res.send(pdf);
});

export const getPaystackTransactions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.listPaystackTransactions(query);

  res.json({
    success: true,
    message: "Paystack transactions retrieved successfully.",
    data: result,
  });
});

/**
 * Public Paystack webhook. Mounted in app.js with express.raw(), so req.body is
 * the untouched Buffer the signature must be checked against.
 */
export const paystackWebhook = async (req, res) => {
  if (!isValidSignature(req.body, req.get("x-paystack-signature"))) {
    return res.status(401).json({ success: false, message: "Invalid signature." });
  }

  let event;

  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, message: "Invalid payload." });
  }

  try {
    if (event?.event === "charge.success" && event.data?.reference) {
      // The reference is only a pointer: the transaction is re-verified with Paystack.
      await paymentService.processPaystackReference(
        String(event.data.reference)
      );
    }

    return res.sendStatus(200);
  } catch (error) {
    // A 500 makes Paystack retry later. Processing is idempotent.
    console.error("Paystack webhook processing failed:", error.message);
    return res.status(500).json({ success: false, message: "Processing failed." });
  }
};

export const getMyContributions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.getMyContributions(
    req.user.id,
    query
  );

  res.json({
    success: true,
    message: "Your contributions retrieved successfully.",
    data: result,
  });
});

export const getPendingContributions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.listPendingContributions(query);

  res.json({
    success: true,
    message: "Pending contributions retrieved successfully.",
    data: result,
  });
});

export const getApprovedContributions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.listApprovedContributions(query);

  res.json({
    success: true,
    message: "Approved contributions retrieved successfully.",
    data: result,
  });
});

export const getGroupContributions = asyncHandler(async (req, res) => {
  const groupId = validate(contributionIdSchema, {
    id: req.params.groupId,
  }).id;

  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.getGroupContributions(
    groupId,
    query
  );

  res.json({
    success: true,
    message: "Group contributions retrieved successfully.",
    data: result,
  });
});

export const verifyContribution = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const contribution = await contributionService.verifyContribution(
    id,
    req.user
  );

  // The payment is already saved, so a failed check must not report an error.
  // Opening the group's details page runs the check again.
  try {
    await evaluateGroupForMembership(contribution.group_member_id);
  } catch (error) {
    console.error("Group eligibility check failed:", error);
  }

  res.json({
    success: true,
    message: "Contribution verified successfully.",
    data: { contribution },
  });
});

export const rejectContribution = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const { rejection_reason } = validate(
    rejectContributionSchema,
    req.body
  );

  const contribution = await contributionService.rejectContribution(
    id,
    rejection_reason,
    req.user
  );

  res.json({
    success: true,
    message: "Contribution rejected successfully.",
    data: { contribution },
  });
});