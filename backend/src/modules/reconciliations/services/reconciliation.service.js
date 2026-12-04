
import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  Order,
  PurchasingGroup,
  GroupMember,
  Contribution,
  Delivery,
  DeliveryAdjustment,
  SupplierRefund,
  OrderReconciliation,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";

const REFUND_ADJUSTMENT_TYPES = [
  "refund_for_damaged",
  "refund_for_missing",
];

const money = (value) => new Decimal(value ?? 0);

const sumAmounts = (records, field = "amount") =>
  records.reduce(
    (total, record) => total.plus(record[field] ?? 0),
    new Decimal(0)
  );

const serialize = (record) =>
  typeof record.toJSON === "function" ? record.toJSON() : record;

async function buildReconciliationData(orderId, options = {}) {
  const { transaction, lock = false } = options;

  const queryOptions = transaction ? { transaction } : {};

  if (lock && transaction) {
    queryOptions.lock = transaction.LOCK.UPDATE;
  }

  const order = await Order.findByPk(orderId, queryOptions);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const group = await PurchasingGroup.findByPk(
    order.group_id,
    queryOptions
  );

  if (!group) {
    throw new ApiError(
      404,
      "The purchasing group for this order was not found."
    );
  }

  const members = await GroupMember.findAll({
    where: { group_id: order.group_id },
    ...queryOptions,
  });

  const memberIds = members.map((member) => member.id);

  const contributions = memberIds.length
    ? await Contribution.findAll({
        where: {
          group_member_id: { [Op.in]: memberIds },
          status: "confirmed",
        },
        ...queryOptions,
      })
    : [];

  const payments = contributions.filter(
    (item) => item.type === "payment"
  );

  const memberRefunds = contributions.filter(
    (item) => item.type === "refund"
  );

  const deliveries = await Delivery.findAll({
    where: { order_id: order.id },
    ...queryOptions,
  });

  const deliveryIds = deliveries.map((delivery) => delivery.id);

  const supplierRefunds = await SupplierRefund.findAll({
    where: { order_id: order.id },
    ...queryOptions,
  });

  const adjustments = deliveryIds.length
    ? await DeliveryAdjustment.findAll({
        where: {
          delivery_id: { [Op.in]: deliveryIds },
          type: { [Op.in]: REFUND_ADJUSTMENT_TYPES },
        },
        ...queryOptions,
      })
    : [];

  // Confirmed member payments and actual member refunds.
  const confirmedMemberPayments = sumAmounts(payments);
  const confirmedMemberRefunds = sumAmounts(memberRefunds);

  // Calculate approved member refunds and actual refunds
  // already recorded against each delivery adjustment.
  const memberRefundsByAdjustment = new Map();

  for (const refund of memberRefunds) {
    if (!refund.delivery_adjustment_id) continue;

    const key = String(refund.delivery_adjustment_id);

    memberRefundsByAdjustment.set(
      key,
      (memberRefundsByAdjustment.get(key) || new Decimal(0))
        .plus(refund.amount)
    );
  }

  const memberRefundObligations = adjustments.map((adjustment) => {
    const approved = money(adjustment.member_refund_amount);

    const paid =
      memberRefundsByAdjustment.get(String(adjustment.id)) ||
      new Decimal(0);

    const outstanding = Decimal.max(
      approved.minus(paid),
      0
    );

    return {
      delivery_adjustment_id: adjustment.id,
      delivery_id: adjustment.delivery_id,
      type: adjustment.type,
      approved_amount: approved.toFixed(2),
      refunded_amount: paid.toFixed(2),
      outstanding_amount: outstanding.toFixed(2),
    };
  });

  const approvedMemberRefunds = sumAmounts(
    adjustments,
    "member_refund_amount"
  );

  const memberRefundsOutstanding = memberRefundObligations.reduce(
    (total, item) =>
      total.plus(item.outstanding_amount),
    new Decimal(0)
  );

  // Actual supplier cost and supplier refunds received.
  const actualSupplierCost = money(order.actual_total_cost);
  const supplierRefundsReceived = sumAmounts(supplierRefunds);

  // Delivery fees remain separate from group profit.
  const paidDeliveries = deliveries.filter(
    (delivery) => delivery.fee_status === "paid"
  );

  const unpaidDeliveries = deliveries.filter(
    (delivery) => delivery.fee_status === "unpaid"
  );

  const deliveryFeesCollected = sumAmounts(
    paidDeliveries,
    "delivery_fee"
  );

  const deliveryFeesOutstanding = sumAmounts(
    unpaidDeliveries,
    "delivery_fee"
  );

  // Calculate supplier refunds expected but not yet received.
  const expectedSupplierRefunds = sumAmounts(
    adjustments,
    "refund_amount"
  );

  const supplierRefundsByAdjustment = new Map();

  for (const refund of supplierRefunds) {
    if (!refund.delivery_adjustment_id) continue;

    const key = String(refund.delivery_adjustment_id);

    supplierRefundsByAdjustment.set(
      key,
      (supplierRefundsByAdjustment.get(key) || new Decimal(0))
        .plus(refund.amount)
    );
  }

  let outstandingExpectedSupplierRefunds = new Decimal(0);

  for (const adjustment of adjustments) {
    const expected = money(adjustment.refund_amount);

    const received =
      supplierRefundsByAdjustment.get(String(adjustment.id)) ||
      new Decimal(0);

    const outstanding = Decimal.max(
      expected.minus(received),
      0
    );

    outstandingExpectedSupplierRefunds =
      outstandingExpectedSupplierRefunds.plus(outstanding);
  }

  // Main group financial position.
  const netSupplierCost = actualSupplierCost.minus(
    supplierRefundsReceived
  );

  const groupBalance = confirmedMemberPayments
    .minus(confirmedMemberRefunds)
    .minus(netSupplierCost);

  const groupSurplus = Decimal.max(groupBalance, 0);

  const groupShortfall = Decimal.max(groupBalance.negated(), 0);

  // Surplus available after approved member refund obligations.
  const distributableSurplus = Decimal.max(
    groupSurplus.minus(memberRefundsOutstanding),
    0
  );

  const transactionSnapshot = {
    calculated_at: new Date().toISOString(),

    members: members.map((member) => ({
      id: member.id,
      user_id: member.user_id,
      full_name: member.full_name,
      status: member.status,
    })),

    member_payments: payments.map(serialize),

    member_refunds: memberRefunds.map(serialize),

    member_refund_obligations: {
      approved_total: approvedMemberRefunds.toFixed(2),
      actually_refunded: sumAmounts(
        memberRefundObligations,
        "refunded_amount"
      ).toFixed(2),
      outstanding: memberRefundsOutstanding.toFixed(2),
      adjustments: memberRefundObligations,
    },

    supplier_refunds: supplierRefunds.map(serialize),

    delivery_fees: {
      collected: paidDeliveries.map(serialize),
      outstanding: unpaidDeliveries.map(serialize),
    },

    supplier_refund_adjustments: adjustments.map(serialize),

    calculation: {
      confirmed_member_payments:
        confirmedMemberPayments.toFixed(2),

      confirmed_member_refunds:
        confirmedMemberRefunds.toFixed(2),

      approved_member_refunds:
        approvedMemberRefunds.toFixed(2),

      member_refunds_outstanding:
        memberRefundsOutstanding.toFixed(2),

      actual_supplier_cost:
        actualSupplierCost.toFixed(2),

      supplier_refunds_received:
        supplierRefundsReceived.toFixed(2),

      net_supplier_cost:
        netSupplierCost.toFixed(2),

      group_balance:
        groupBalance.toFixed(2),

      group_surplus:
        groupSurplus.toFixed(2),

      group_shortfall:
        groupShortfall.toFixed(2),

      distributable_surplus:
        distributableSurplus.toFixed(2),

      expected_supplier_refunds:
        expectedSupplierRefunds.toFixed(2),

      outstanding_expected_supplier_refunds:
        outstandingExpectedSupplierRefunds.toFixed(2),

      delivery_fees_collected:
        deliveryFeesCollected.toFixed(2),

      delivery_fees_outstanding:
        deliveryFeesOutstanding.toFixed(2),
    },

    exclusions: [
      "Unconfirmed member payments",
      "Unconfirmed member refunds",
      "Expected supplier refunds not actually received",
      "Uncollected withdrawal penalties",
      "Withdrawal refund obligations not linked to delivery adjustments",
      "Delivery fees not collected",
    ],
  };

  return {
    order,
    group,

    totals: {
      confirmed_member_payments:
        confirmedMemberPayments.toFixed(2),

      confirmed_member_refunds:
        confirmedMemberRefunds.toFixed(2),

      member_refunds_outstanding:
        memberRefundsOutstanding.toFixed(2),

      actual_supplier_cost:
        actualSupplierCost.toFixed(2),

      supplier_refunds_received:
        supplierRefundsReceived.toFixed(2),

      delivery_fees_collected:
        deliveryFeesCollected.toFixed(2),

      delivery_fees_outstanding:
        deliveryFeesOutstanding.toFixed(2),

      group_surplus:
        groupSurplus.toFixed(2),

      group_shortfall:
        groupShortfall.toFixed(2),
    },

    outstanding_expected_supplier_refunds:
      outstandingExpectedSupplierRefunds.toFixed(2),

    distributable_surplus:
      distributableSurplus.toFixed(2),

    group_balance:
      groupBalance.toFixed(2),

    transaction_snapshot: transactionSnapshot,
  };
}

// Read-only preview. Nothing is saved to the database.
export async function previewReconciliation(orderId) {
  return buildReconciliationData(orderId);
}

// Finalize and save an immutable reconciliation revision.
export async function finalizeReconciliation(
  orderId,
  admin,
  notes = null
) {
  if (!admin?.id) {
    throw new ApiError(
      401,
      "Authenticated admin information is missing."
    );
  }

  return sequelize.transaction(async (transaction) => {
    const data = await buildReconciliationData(orderId, {
      transaction,
      lock: true,
    });

    const latestReconciliation =
      await OrderReconciliation.findOne({
        where: { order_id: data.order.id },
        order: [["revision", "DESC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

    const revision = latestReconciliation
      ? Number(latestReconciliation.revision) + 1
      : 1;

    const reconciliation = await OrderReconciliation.create(
      {
        order_id: data.order.id,
        revision,
        status: "finalized",

        ...data.totals,

        transaction_snapshot: data.transaction_snapshot,

        notes,
        finalized_by: admin.id,
        finalized_at: new Date(),
      },
      { transaction }
    );

    return reconciliation;
  });
}

// Retrieve previously finalized reports.
export async function getReconciliationHistory(orderId) {
  const order = await Order.findByPk(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  return OrderReconciliation.findAll({
    where: { order_id: order.id },
    order: [["revision", "DESC"]],
  });
}

export default {
  previewReconciliation,
  finalizeReconciliation,
  getReconciliationHistory,
};
