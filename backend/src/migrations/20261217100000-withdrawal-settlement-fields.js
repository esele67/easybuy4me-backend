import { DataTypes } from "sequelize";

export async function up(queryInterface) {
  await queryInterface.addColumn("users", "bank_name", { type: DataTypes.STRING(100), allowNull: true });
  await queryInterface.addColumn("users", "account_name", { type: DataTypes.STRING(150), allowNull: true });
  await queryInterface.addColumn("users", "account_number", { type: DataTypes.STRING(20), allowNull: true });
  await queryInterface.addColumn("withdrawal_requests", "after_full_payment", {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn("withdrawal_requests", "after_full_payment");
  await queryInterface.removeColumn("users", "account_number");
  await queryInterface.removeColumn("users", "account_name");
  await queryInterface.removeColumn("users", "bank_name");
}