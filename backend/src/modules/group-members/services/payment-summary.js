import Decimal from "decimal.js";
import { Contribution } from "../../../models/index.js";

// Net paid per membership: confirmed payments minus confirmed refunds.
export async function getNetPaid(membershipIds, transaction) {
  const totals = new Map(membershipIds.map((id) => [Number(id), new Decimal(0)]));

  const records = await Contribution.findAll({
    where: { group_member_id: membershipIds, status: "confirmed" },
    attributes: ["group_member_id", "type", "amount"],
    transaction,
  });

  for (const record of records) {
    const id = Number(record.group_member_id);
    const current = totals.get(id);
    totals.set(
      id,
      record.type === "refund" ? current.minus(record.amount) : current.plus(record.amount)
    );
  }

  return totals;
}