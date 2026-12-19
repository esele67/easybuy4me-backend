import { DataTypes } from "sequelize";
import { sequelize } from "./index.js";

const big = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });

export const WithdrawalResolution = sequelize.define(
  "WithdrawalResolution",
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    group_id: big(),
    withdrawal_request_id: big(),
    group_member_id: big(),
    submitted_by: big(),
    reviewed_by: big(true),
    refund_contribution_id: big(true),
    status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "pending_admin_review" },
    explanation: { type: DataTypes.STRING(1000), allowNull: false },
    decision_note: { type: DataTypes.STRING(1000) },
    original_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    member_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    new_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    penalty_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    refund_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    reviewed_at: { type: DataTypes.DATE },
    completed_at: { type: DataTypes.DATE },
  },
  { tableName: "withdrawal_resolutions", timestamps: true, underscored: true }
);