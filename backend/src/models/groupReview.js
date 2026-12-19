import { DataTypes } from "sequelize";
import { sequelize } from "./index.js";

// One row per review round, so the review history is kept.
export const GroupReview = sequelize.define(
  "GroupReview",
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    group_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    status: {
      type: DataTypes.ENUM("pending", "approved", "rejected"),
      allowNull: false,
      defaultValue: "pending",
    },
    reviewed_by: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    note: { type: DataTypes.STRING(500), allowNull: true },
  },
  { tableName: "group_reviews", timestamps: true, underscored: true }
);