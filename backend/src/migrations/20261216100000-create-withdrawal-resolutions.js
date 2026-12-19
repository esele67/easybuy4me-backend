import { DataTypes } from "sequelize";

const BIG = DataTypes.BIGINT.UNSIGNED;
const money = { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 };
const fk = (table, allowNull = false) => ({
  type: BIG,
  allowNull,
  references: { model: table, key: "id" },
  onUpdate: "CASCADE",
  onDelete: "RESTRICT",
});

export async function up(queryInterface) {
  await queryInterface.createTable("withdrawal_resolutions", {
    id: { type: BIG, allowNull: false, autoIncrement: true, primaryKey: true },
    group_id: fk("purchasing_groups"),
    withdrawal_request_id: fk("withdrawal_requests"),
    group_member_id: fk("group_members"),
    submitted_by: fk("users"),
    reviewed_by: fk("users", true),
    refund_contribution_id: fk("contributions", true),
    status: {
      type: DataTypes.ENUM(
        "pending_admin_review", "info_requested", "refund_approved",
        "refund_completed", "reduction_approved", "completed", "rejected"
      ),
      allowNull: false,
      defaultValue: "pending_admin_review",
    },
    explanation: { type: DataTypes.STRING(1000), allowNull: false },
    decision_note: { type: DataTypes.STRING(1000), allowNull: true },
    original_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    member_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    new_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    penalty_amount: money,
    refund_amount: money,
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex("withdrawal_resolutions", ["group_id", "status"]);
  await queryInterface.addIndex("withdrawal_resolutions", ["withdrawal_request_id"]);
}

export async function down(queryInterface) {
  await queryInterface.dropTable("withdrawal_resolutions");
}