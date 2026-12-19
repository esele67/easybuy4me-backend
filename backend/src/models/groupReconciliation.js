import { DataTypes } from "sequelize";
import { sequelize } from "./index.js";

export const GroupReconciliation = sequelize.define(
  "GroupReconciliation",
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    group_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    revision: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    totals: {
      type: DataTypes.JSON,
      allowNull: false,
      // Some MySQL-compatible servers return JSON columns as text.
      get() {
        const value = this.getDataValue("totals");
        return typeof value === "string" ? JSON.parse(value) : value;
      },
    },
    notes: { type: DataTypes.STRING(1000) },
    finalized_by: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    finalized_at: { type: DataTypes.DATE, allowNull: false },
  },
  { tableName: "group_reconciliations", timestamps: true, underscored: true }
);