import { DataTypes } from "sequelize";

export async function up(queryInterface) {
  const { sequelize } = queryInterface;

  // Existing enum values keep their order; new values are only appended.
  await sequelize.query(
    "ALTER TABLE contributions MODIFY COLUMN method ENUM('bank_transfer','cash','pos','other','paystack') NOT NULL"
  );
  await sequelize.query(
    "ALTER TABLE contributions MODIFY COLUMN status ENUM('pending','confirmed','rejected','failed','abandoned') NOT NULL DEFAULT 'pending'"
  );

  await queryInterface.addColumn("contributions", "paystack_reference", {
    type: DataTypes.STRING(100),
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "paystack_transaction_id", {
    type: DataTypes.STRING(40),
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "paystack_authorization_url", {
    type: DataTypes.STRING(255),
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "paystack_channel", {
    type: DataTypes.STRING(30),
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "gateway_response", {
    type: DataTypes.STRING(255),
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "paid_at", {
    type: DataTypes.DATE,
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "expires_at", {
    type: DataTypes.DATE,
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "receipt_number", {
    type: DataTypes.STRING(40),
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "receipt_generated_at", {
    type: DataTypes.DATE,
    allowNull: true
  });
  await queryInterface.addColumn("contributions", "receipt_error", {
    type: DataTypes.STRING(255),
    allowNull: true
  });

  await queryInterface.addIndex("contributions", ["paystack_reference"], {
    unique: true,
    name: "contributions_paystack_reference_unique"
  });
  await queryInterface.addIndex("contributions", ["receipt_number"], {
    unique: true,
    name: "contributions_receipt_number_unique"
  });
  await queryInterface.addIndex("contributions", ["method", "status", "expires_at"], {
    name: "contributions_paystack_expiry_idx"
  });
}

// The enum values are deliberately NOT reverted: doing so would fail (or
// corrupt data) once Paystack rows exist, and historical rows must stay intact.
export async function down(queryInterface) {
  await queryInterface.removeIndex("contributions", "contributions_paystack_expiry_idx");
  await queryInterface.removeIndex("contributions", "contributions_receipt_number_unique");
  await queryInterface.removeIndex("contributions", "contributions_paystack_reference_unique");

  for (const column of [
    "receipt_error",
    "receipt_generated_at",
    "receipt_number",
    "expires_at",
    "paid_at",
    "gateway_response",
    "paystack_channel",
    "paystack_authorization_url",
    "paystack_transaction_id",
    "paystack_reference"
  ]) {
    await queryInterface.removeColumn("contributions", column);
  }
}