import { DataTypes } from "sequelize";

const BIG = DataTypes.BIGINT.UNSIGNED;
const PICKUP =
  "No. 120 Dan Tsoho Plaza, Custom Line, Makurdi Road, Lafia, Nasarawa State";

const fk = (table, allowNull = false) => ({
  type: BIG,
  allowNull,
  references: { model: table, key: "id" },
  onUpdate: "CASCADE",
  onDelete: "RESTRICT",
});
const id = { type: BIG, allowNull: false, autoIncrement: true, primaryKey: true };
const stamps = {
  created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
};

export async function up(queryInterface) {
  const { sequelize } = queryInterface;

  // Orders: one per membership. Old group orders keep group_member_id = NULL.
  await queryInterface.addColumn("orders", "group_member_id", fk("group_members", true));
  await queryInterface.addColumn("orders", "product_id", fk("products", true));
  await queryInterface.addIndex("orders", ["group_member_id"], {
    unique: true,
    name: "orders_group_member_unique",
  });

  // The foreign key needs a normal index before the unique one can go.
  await queryInterface.addIndex("orders", ["group_id"], { name: "orders_group_id_idx" });
  const indexes = await queryInterface.showIndex("orders");
  const unique = indexes.find(
    (i) => i.unique && !i.primary && i.fields.length === 1 && i.fields[0].attribute === "group_id"
  );
  if (unique) await queryInterface.removeIndex("orders", unique.name);

  await sequelize.query("ALTER TABLE orders MODIFY supplier_name VARCHAR(190) NULL");
  await sequelize.query("ALTER TABLE orders MODIFY actual_total_cost DECIMAL(14,2) NULL");

  await queryInterface.createTable("notifications", {
    id,
    user_id: fk("users"),
    group_id: fk("purchasing_groups", true),
    title: { type: DataTypes.STRING(150), allowNull: false },
    message: { type: DataTypes.STRING(500), allowNull: false },
    dedupe_key: { type: DataTypes.STRING(100), allowNull: false },
    read_at: { type: DataTypes.DATE, allowNull: true },
    ...stamps,
  });
  await queryInterface.addIndex("notifications", ["user_id", "dedupe_key"], { unique: true });

  await queryInterface.createTable("extension_requests", {
    id,
    group_id: fk("purchasing_groups"),
    requested_by: fk("users"),
    current_deadline: { type: DataTypes.DATEONLY, allowNull: true },
    requested_date: { type: DataTypes.DATEONLY, allowNull: false },
    reason: { type: DataTypes.STRING(500), allowNull: false },
    status: {
      type: DataTypes.ENUM("pending", "approved", "rejected"),
      allowNull: false,
      defaultValue: "pending",
    },
    decided_by: fk("users", true),
    decided_at: { type: DataTypes.DATE, allowNull: true },
    decision_note: { type: DataTypes.STRING(500), allowNull: true },
    ...stamps,
  });
  await queryInterface.addIndex("extension_requests", ["group_id", "status"]);

  await queryInterface.createTable("app_settings", {
    id,
    name: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    value: { type: DataTypes.STRING(500), allowNull: false },
    ...stamps,
  });
  const now = new Date();
  await queryInterface.bulkInsert("app_settings", [
    { name: "pickup_location", value: PICKUP, created_at: now, updated_at: now },
  ]);
}

// Only the new tables are reversible; individual orders cannot be merged back.
export async function down(queryInterface) {
  await queryInterface.dropTable("app_settings");
  await queryInterface.dropTable("extension_requests");
  await queryInterface.dropTable("notifications");
}