import { DataTypes } from "sequelize";

const BIG = DataTypes.BIGINT.UNSIGNED;
const fk = (table, allowNull = false) => ({
  type: BIG,
  allowNull,
  references: { model: table, key: "id" },
  onUpdate: "CASCADE",
  onDelete: "RESTRICT",
});

export async function up(queryInterface) {
  // active_membership_id stops two live orders; a cancelled order releases it.
  await queryInterface.addColumn("orders", "active_membership_id", { type: BIG, allowNull: true });
  await queryInterface.sequelize.query(
    "UPDATE orders SET active_membership_id = group_member_id WHERE status <> 'cancelled'"
  );
  await queryInterface.addIndex("orders", ["active_membership_id"], {
    unique: true,
    name: "orders_active_membership_unique",
  });
  await queryInterface.addIndex("orders", ["group_member_id"], { name: "orders_group_member_idx" });
  await queryInterface.removeIndex("orders", "orders_group_member_unique");

  const extra = {
    cancellation_type: { type: DataTypes.STRING(20), allowNull: true },
    cancel_reason: { type: DataTypes.STRING(500), allowNull: true },
    fee_refund_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
    fee_refund_reference: { type: DataTypes.STRING(80), allowNull: true },
    fee_refunded_at: { type: DataTypes.DATE, allowNull: true },
  };
  for (const [name, definition] of Object.entries(extra)) {
    await queryInterface.addColumn("orders", name, definition);
  }

  await queryInterface.createTable("group_reconciliations", {
    id: { type: BIG, allowNull: false, autoIncrement: true, primaryKey: true },
    group_id: fk("purchasing_groups"),
    revision: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    totals: { type: DataTypes.JSON, allowNull: false },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    finalized_by: fk("users"),
    finalized_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex("group_reconciliations", ["group_id", "revision"], { unique: true });
}

export async function down(queryInterface) {
  await queryInterface.dropTable("group_reconciliations");
}