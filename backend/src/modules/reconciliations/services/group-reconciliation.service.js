import Decimal from "decimal.js";
import {
  sequelize,
  Contribution,
  Delivery,
  GroupMember,
  Order,
  OrderReconciliation,
  Product,
  PurchasingGroup,
  User,
} from "../../../models/index.js";
import { GroupReconciliation } from "../../../models/groupReconciliation.js";
import ApiError from "../../../utils/ApiError.js";

const sum = (list, pick) =>
  list.reduce((total, item) => total.plus(pick(item) || 0), new Decimal(0));

export const listGroups = () =>
  PurchasingGroup.findAll({
    attributes: ["id", "name", "status"],
    include: [{ model: Product, as: "product", attributes: ["id", "name", "image_url"] }],
    order: [["createdAt", "DESC"]],
  });

// Sales only: EasyBuy4Me sells its own goods, so there is no purchase cost.
export async function preview(groupId, transaction) {
  const group = await PurchasingGroup.findByPk(groupId, { transaction });
  if (!group) throw new ApiError(404, "Purchasing group not found.");

  const members = await GroupMember.findAll({
    where: { group_id: group.id },
    include: [{ model: User, as: "user", attributes: ["id", "profile_picture_url"] }],
    transaction,
  });
  const ids = members.map((m) => m.id);
  const records = await Contribution.findAll({
    where: { group_member_id: ids, status: ["confirmed", "pending"] },
    transaction,
  });
  const orders = await Order.findAll({ where: { group_id: group.id }, transaction });
  const deliveries = await Delivery.findAll({ where: { group_member_id: ids }, transaction });

  const of = (type, status) => records.filter((r) => r.type === type && r.status === status);
  const payments = of("payment", "confirmed");
  const refunds = of("refund", "confirmed");
  const active = members.filter((m) => ["active", "withdrawing"].includes(m.status));
  const netOf = (member) => {
    const mine = (r) => Number(r.group_member_id) === Number(member.id);
    return sum(payments.filter(mine), (r) => r.amount).minus(
      sum(refunds.filter(mine), (r) => r.amount)
    );
  };

  const expected = sum(active, (m) => m.amount_due);
  const paid = sum(payments, (r) => r.amount);
  const refunded = sum(refunds, (r) => r.amount);
  const owed = sum(of("refund", "pending"), (r) => r.amount);
  const outstanding = active.reduce(
    (total, m) => total.plus(Decimal.max(new Decimal(m.amount_due).minus(netOf(m)), 0)),
    new Decimal(0)
  );
  const fees = (status) =>
    sum(deliveries.filter((d) => d.fee_status === status), (d) => d.delivery_fee);

  const totals = {
    expected_sales: expected,
    confirmed_payments: paid,
    refunds_paid: refunded,
    refunds_pending: owed,
    net_collected: paid.minus(refunded),
    outstanding_from_members: outstanding,
    balance: paid.minus(refunded).minus(owed).minus(expected),
    delivery_fees_collected: fees("paid"),
    delivery_fees_outstanding: fees("unpaid"),
    delivery_fee_refunds_due: sum(
      orders.filter((o) => !o.fee_refunded_at),
      (o) => o.fee_refund_amount
    ),
  };

  return {
    group: { id: group.id, name: group.name, status: group.status },
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v.toFixed(2)])),
    refunds: records
      .filter((r) => r.type === "refund")
      .map((r) => ({
        id: r.id,
        member: members.find((m) => Number(m.id) === Number(r.group_member_id))?.full_name,
        member_profile_picture_url:
          members.find((m) => Number(m.id) === Number(r.group_member_id))?.user
            ?.profile_picture_url || null,
        amount: r.amount,
        status: r.status,
        method: r.method,
        reference: r.reference,
        reason: r.withdrawal_request_id ? "withdrawal" : r.reason,
        date: r.payment_date,
      })),
    counts: {
      active_members: active.length,
      orders: orders.filter((o) => o.status !== "cancelled").length,
      completed_orders: orders.filter((o) => o.status === "completed").length,
      pending_payments: of("payment", "pending").length,
    },
  };
}

export async function finalize(groupId, admin, notes) {
  return sequelize.transaction(async (transaction) => {
    await PurchasingGroup.findByPk(groupId, { transaction, lock: transaction.LOCK.UPDATE });
    const data = await preview(groupId, transaction);
    const last = await GroupReconciliation.findOne({
      where: { group_id: groupId },
      order: [["revision", "DESC"]],
      transaction,
    });

    return GroupReconciliation.create(
      {
        group_id: groupId,
        revision: (last?.revision || 0) + 1,
        totals: { ...data.totals, ...data.counts },
        notes: notes || null,
        finalized_by: admin.id,
        finalized_at: new Date(),
      },
      { transaction }
    );
  });
}

// Reports on old group orders are included so nothing already saved is lost.
export async function history(groupId) {
  const current = await GroupReconciliation.findAll({ where: { group_id: groupId } });
  const orders = await Order.findAll({
    where: { group_id: groupId, group_member_id: null },
    attributes: ["id"],
  });
  const legacy = orders.length
    ? await OrderReconciliation.findAll({ where: { order_id: orders.map((o) => o.id) } })
    : [];

  return [
    ...current.map((r) => ({
      id: `g${r.id}`,
      revision: r.revision,
      finalized_at: r.finalized_at,
      notes: r.notes,
      totals: r.totals,
    })),
    ...legacy.map((r) => ({
      id: `o${r.id}`,
      legacy: true,
      revision: r.revision,
      finalized_at: r.finalized_at,
      notes: r.notes,
      totals: {
        confirmed_payments: r.confirmed_member_payments,
        refunds_paid: r.confirmed_member_refunds,
        refunds_pending: r.member_refunds_outstanding,
        net_collected: new Decimal(r.confirmed_member_payments).minus(r.confirmed_member_refunds).toFixed(2),
        balance: new Decimal(r.group_surplus).minus(r.group_shortfall).toFixed(2),
      },
    })),
  ].sort((a, b) => new Date(b.finalized_at) - new Date(a.finalized_at));
}
