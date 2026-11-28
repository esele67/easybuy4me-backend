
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
  await queryInterface.createTable("delivery_adjustments", {
    id,
    delivery_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      references: { model: "deliveries", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT"
    },
    type: {
      type: DataTypes.ENUM(
        "replacement_for_damaged",
        "replacement_for_missing",
        "refund_for_damaged",
        "refund_for_missing"
      ),
      allowNull: false
    },
    quantity: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false
    },
    refund_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    supplier_reference: {
      type: DataTypes.STRING(100),
      allowNull: true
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

  await queryInterface.addIndex(
    "delivery_adjustments",
    ["delivery_id", "type"]
  );

  await queryInterface.addIndex(
    "delivery_adjustments",
    ["recorded_by"]
  );
}

export async function down(queryInterface) {
  await queryInterface.dropTable("delivery_adjustments");
}
