import { Op, fn, col } from "sequelize";

import { Contribution } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";

const PERIODS = {
  "7d": { type: "day", amount: 7 },
  "30d": { type: "day", amount: 30 },
  "3m": { type: "month", amount: 3 },
  "6m": { type: "month", amount: 6 },
  "1y": { type: "month", amount: 12 },
};

function getDateRange(period) {
  const config = PERIODS[period];
  if (!config) throw new ApiError(400, "Invalid dashboard period.");

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const end = new Date(Date.UTC(year, month, now.getUTCDate() + 1));
  let start;

  if (config.type === "day") {
    start = new Date(end);
    start.setUTCDate(start.getUTCDate() - config.amount);
  } else {
    start = new Date(Date.UTC(year, month - (config.amount - 1), 1));
  }

  return { start, end, config };
}

function buildBuckets(start, config) {
  const cursor = new Date(start);
  const monthly = config.type === "month";

  return Array.from({ length: config.amount }, () => {
    const bucket = {
      key: cursor.toISOString().slice(0, monthly ? 7 : 10),
      label: cursor.toLocaleDateString("en-GB", {
        ...(monthly
          ? { month: "short", year: "numeric" }
          : { day: "numeric", month: "short" }),
        timeZone: "UTC",
      }),
      contributions: 0,
      refunds: 0,
    };

    if (monthly) cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + 1);

    return bucket;
  });
}

// EasyBuy4Me sells its own goods, so only money in and refunds are tracked.
export async function getFinancialPerformance(period = "30d") {
  const { start, end, config } = getDateRange(period);
  const format = config.type === "day" ? "%Y-%m-%d" : "%Y-%m";
  const periodColumn = fn("DATE_FORMAT", col("payment_date"), format);

  const rows = await Contribution.findAll({
    attributes: [[periodColumn, "period"], "type", [fn("SUM", col("amount")), "total"]],
    where: {
      status: "confirmed",
      type: { [Op.in]: ["payment", "refund"] },
      payment_date: { [Op.gte]: start, [Op.lt]: end },
    },
    group: [periodColumn, col("type")],
    raw: true,
  });

  const chartData = buildBuckets(start, config);
  const buckets = new Map(chartData.map((item) => [item.key, item]));
  const totals = { confirmedContributions: 0, confirmedRefunds: 0 };

  for (const row of rows) {
    const bucket = buckets.get(row.period);
    if (!bucket) continue;
    const amount = Number(row.total || 0);

    if (row.type === "payment") {
      bucket.contributions = amount;
      totals.confirmedContributions += amount;
    } else {
      bucket.refunds = amount;
      totals.confirmedRefunds += amount;
    }
  }

  return { period, chartData, totals };
}