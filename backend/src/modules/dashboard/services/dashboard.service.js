
import { Op, fn, col } from "sequelize";

import { Contribution, Order } from "../../../models/index.js";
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

  if (!config) {
    throw new ApiError(400, "Invalid dashboard period.");
  }

  const now = new Date();
  const end = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1
    )
  );

  let start;

  if (config.type === "day") {
    start = new Date(end);
    start.setUTCDate(start.getUTCDate() - config.amount);
  } else {
    start = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - (config.amount - 1),
        1
      )
    );
  }

  return { start, end, config };
}

function dateKey(date, type) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");

  if (type === "month") {
    return `${year}-${month}`;
  }

  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatLabel(date, type) {
  if (type === "month") {
    return date.toLocaleDateString("en-GB", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function buildBuckets(start, config) {
  const buckets = [];
  const cursor = new Date(start);

  for (let i = 0; i < config.amount; i++) {
    buckets.push({
      key: dateKey(cursor, config.type),
      label: formatLabel(cursor, config.type),
      contributions: 0,
      purchaseCosts: 0,
      refunds: 0,
    });

    if (config.type === "day") {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    } else {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }

  return buckets;
}

async function getContributionTotals(start, end, dateFormat) {
  return Contribution.findAll({
    attributes: [
      [fn("DATE_FORMAT", col("payment_date"), dateFormat), "period"],
      "type",
      [fn("SUM", col("amount")), "total"],
    ],
    where: {
      status: "confirmed",
      type: {
        [Op.in]: ["payment", "refund"],
      },
      payment_date: {
        [Op.gte]: start,
        [Op.lt]: end,
      },
    },
    group: [
      fn("DATE_FORMAT", col("payment_date"), dateFormat),
      col("type"),
    ],
    raw: true,
  });
}

async function getPurchaseCostTotals(start, end, dateFormat) {
  return Order.findAll({
    attributes: [
      [fn("DATE_FORMAT", col("created_at"), dateFormat), "period"],
      [fn("SUM", col("actual_total_cost")), "total"],
    ],
    where: {
      createdAt: {
        [Op.gte]: start,
        [Op.lt]: end,
      },
      actual_total_cost: {
        [Op.gt]: 0,
      },
    },
    group: [fn("DATE_FORMAT", col("created_at"), dateFormat)],
    raw: true,
  });
}

export async function getFinancialPerformance(period = "30d") {
  const { start, end, config } = getDateRange(period);

  const dateFormat =
    config.type === "day" ? "%Y-%m-%d" : "%Y-%m";

  const [contributionRows, purchaseRows] = await Promise.all([
    getContributionTotals(start, end, dateFormat),
    getPurchaseCostTotals(start, end, dateFormat),
  ]);

  const chartData = buildBuckets(start, config);
  const bucketMap = new Map(
    chartData.map((item) => [item.key, item])
  );

  let totalContributions = 0;
  let totalRefunds = 0;
  let totalPurchaseCosts = 0;

  for (const row of contributionRows) {
    const bucket = bucketMap.get(row.period);
    const amount = Number(row.total || 0);

    if (!bucket) continue;

    if (row.type === "payment") {
      bucket.contributions = amount;
      totalContributions += amount;
    }

    if (row.type === "refund") {
      bucket.refunds = amount;
      totalRefunds += amount;
    }
  }

  for (const row of purchaseRows) {
    const bucket = bucketMap.get(row.period);
    const amount = Number(row.total || 0);

    if (!bucket) continue;

    bucket.purchaseCosts = amount;
    totalPurchaseCosts += amount;
  }

  return {
    period,
    chartData,
    totals: {
      confirmedContributions: totalContributions,
      confirmedRefunds: totalRefunds,
      actualPurchaseCosts: totalPurchaseCosts,
    },
  };
}
