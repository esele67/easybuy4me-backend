import { DataTypes } from "sequelize";

const id = {
  type: DataTypes.BIGINT.UNSIGNED,
  allowNull: false,
  autoIncrement: true,
  primaryKey: true
};

const timestamps = {
  created_at: {
    type: DataTypes.DATE,
    allowNull: false
  },
  updated_at: {
    type: DataTypes.DATE,
    allowNull: false
  }
};

export async function up(queryInterface) {
  await queryInterface.createTable("supplier_refunds", {
    id,
    order_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      references: { model: "orders", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT"
    },
    delivery_adjustment_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      references: { model: "delivery_adjustments", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "SET NULL"
    },
    amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    method: {
      type: DataTypes.ENUM("bank_transfer", "cash", "pos", "other"),
      allowNull: false
    },
    reference: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    received_at: {
      type: DataTypes.DATE,
      allowNull: false
    },
    notes: {
      type: DataTypes.STRING(500),
      allowNull: true
    },
    recorded_by: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      references: { model: "users", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT"
    },
    ...timestamps
  });

  await queryInterface.addIndex("supplier_refunds", ["order_id"]);
  await queryInterface.addIndex(
    "supplier_refunds",
    ["delivery_adjustment_id"]
  );
  await queryInterface.addIndex("supplier_refunds", ["recorded_by"]);
}

export async function down(queryInterface) {
  await queryInterface.dropTable("supplier_refunds");
}
