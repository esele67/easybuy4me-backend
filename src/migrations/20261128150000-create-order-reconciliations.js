
import { DataTypes } from "sequelize";

const id = {
  type: DataTypes.BIGINT.UNSIGNED,
  allowNull: false,
  autoIncrement: true,
  primaryKey: true
};

export async function up(queryInterface) {
  await queryInterface.createTable("order_reconciliations", {
    id,
    order_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      references: { model: "orders", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT"
    },
    revision: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false
    },
    status: {
      type: DataTypes.ENUM("finalized"),
      allowNull: false,
      defaultValue: "finalized"
    },
    confirmed_member_payments: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    confirmed_member_refunds: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    actual_supplier_cost: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    supplier_refunds_received: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    delivery_fees_collected: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    delivery_fees_outstanding: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    group_surplus: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    group_shortfall: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    transaction_snapshot: {
      type: DataTypes.JSON,
      allowNull: false
    },
    notes: {
      type: DataTypes.STRING(1000),
      allowNull: true
    },
    finalized_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      references: { model: "users", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT"
    },
    finalized_at: {
      type: DataTypes.DATE,
      allowNull: false
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false
    }
  });

await queryInterface.addIndex(
  "order_reconciliations",
  ["order_id", "revision"],
  { unique: true, name: "uq_order_reconciliation_revision" }
);

  await queryInterface.addIndex(
    "order_reconciliations",
    ["finalized_by"],
    { name: "idx_order_reconciliation_finalized_by" }
  );
}

export async function down(queryInterface) {
  await queryInterface.dropTable("order_reconciliations");
}
