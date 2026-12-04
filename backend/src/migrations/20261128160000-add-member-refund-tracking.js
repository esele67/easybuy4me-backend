import { DataTypes } from "sequelize";

export async function up(queryInterface) {
  await queryInterface.addColumn(
    "delivery_adjustments",
    "member_refund_amount",
    {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    }
  );

  await queryInterface.addColumn(
    "contributions",
    "delivery_adjustment_id",
    {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      references: {
        model: "delivery_adjustments",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "SET NULL",
    }
  );

  await queryInterface.addIndex(
    "contributions",
    ["delivery_adjustment_id"]
  );

  await queryInterface.addColumn(
    "order_reconciliations",
    "member_refunds_outstanding",
    {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    }
  );
}

export async function down(queryInterface) {
  await queryInterface.removeColumn(
    "order_reconciliations",
    "member_refunds_outstanding"
  );

  await queryInterface.removeIndex(
    "contributions",
    ["delivery_adjustment_id"]
  );

  await queryInterface.removeColumn(
    "contributions",
    "delivery_adjustment_id"
  );

  await queryInterface.removeColumn(
    "delivery_adjustments",
    "member_refund_amount"
  );
}
