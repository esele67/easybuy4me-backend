import { DataTypes } from "sequelize";

export async function up(queryInterface) {
  await queryInterface.addColumn(
    "purchasing_groups",
    "cancellation_reason",
    {
      type: DataTypes.STRING(500),
      allowNull: true
    }
  );

  await queryInterface.addColumn(
    "purchasing_groups",
    "cancelled_by",
    {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      references: {
        model: "users",
        key: "id"
      },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT"
    }
  );

  await queryInterface.addColumn(
    "purchasing_groups",
    "cancelled_at",
    {
      type: DataTypes.DATE,
      allowNull: true
    }
  );
}

export async function down(queryInterface) {
  await queryInterface.removeColumn(
    "purchasing_groups",
    "cancelled_at"
  );

  await queryInterface.removeColumn(
    "purchasing_groups",
    "cancelled_by"
  );

  await queryInterface.removeColumn(
    "purchasing_groups",
    "cancellation_reason"
  );
}