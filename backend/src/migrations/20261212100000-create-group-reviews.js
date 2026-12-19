import { DataTypes } from "sequelize";

const userOrGroup = (table, allowNull) => ({
  type: DataTypes.BIGINT.UNSIGNED,
  allowNull,
  references: { model: table, key: "id" },
  onUpdate: "CASCADE",
  onDelete: "RESTRICT",
});

export async function up(queryInterface) {
  await queryInterface.createTable("group_reviews", {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true,
    },
    group_id: userOrGroup("purchasing_groups", false),
    status: {
      type: DataTypes.ENUM("pending", "approved", "rejected"),
      allowNull: false,
      defaultValue: "pending",
    },
    reviewed_by: userOrGroup("users", true),
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    note: { type: DataTypes.STRING(500), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });

  await queryInterface.addIndex("group_reviews", ["group_id", "status"]);
}

export async function down(queryInterface) {
  await queryInterface.dropTable("group_reviews");
}