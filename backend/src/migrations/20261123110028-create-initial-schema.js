
import { DataTypes } from "sequelize";

const id = {
  type: DataTypes.BIGINT.UNSIGNED,
  allowNull: false,
  autoIncrement: true,
  primaryKey: true
};

const fk = (table, allowNull = false) => ({
  type: DataTypes.BIGINT.UNSIGNED,
  allowNull,
  references: { model: table, key: "id" },
  onUpdate: "CASCADE",
  onDelete: "RESTRICT"
});

const timestamps = {
  created_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  updated_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
};

export async function up(queryInterface) {
  // 1. USERS
  await queryInterface.createTable("users", {
    id,
    full_name: { type: DataTypes.STRING(150), allowNull: false },
    email: { type: DataTypes.STRING(190), allowNull: false, unique: true },
    phone: { type: DataTypes.STRING(20), allowNull: true, unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    role: {
      type: DataTypes.ENUM(
        "super_admin", "admin", "member",
        "group_leader", "cooperative_manager", "delivery_agent"
      ),
      allowNull: false,
      defaultValue: "member"
    },
    status: {
      type: DataTypes.ENUM("active", "suspended"),
      allowNull: false,
      defaultValue: "active"
    },
    ...timestamps
  });

  // 2. COOPERATIVES
  await queryInterface.createTable("cooperatives", {
    id,
    name: { type: DataTypes.STRING(150), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    org_type: {
      type: DataTypes.ENUM(
        "staff_cooperative", "community_association",
        "farmers_cooperative", "religious_body",
        "trade_association", "other"
      ),
      allowNull: false
    },
    location: { type: DataTypes.STRING(150), allowNull: true },
    manager_id: fk("users"),
    status: {
      type: DataTypes.ENUM("active", "inactive"),
      allowNull: false,
      defaultValue: "active"
    },
    ...timestamps
  });

  // 3. COOPERATIVE MEMBERS
  await queryInterface.createTable("cooperative_members", {
    id,
    cooperative_id: fk("cooperatives"),
    user_id: fk("users", true),
    full_name: { type: DataTypes.STRING(150), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: true },
    status: {
      type: DataTypes.ENUM("active", "removed"),
      allowNull: false,
      defaultValue: "active"
    },
    ...timestamps
  });

  // 4. PRODUCTS
  await queryInterface.createTable("products", {
    id,
    name: { type: DataTypes.STRING(190), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    sku: { type: DataTypes.STRING(40), allowNull: true, unique: true },
    category: { type: DataTypes.STRING(100), allowNull: true },
    image_url: { type: DataTypes.STRING(500), allowNull: true },
    unit: {
      type: DataTypes.ENUM(
        "piece", "bag", "kg", "litre", "carton",
        "jerrycan", "pack", "set", "bundle", "crate"
      ),
      allowNull: false
    },
    regular_price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM("active", "inactive"),
      allowNull: false,
      defaultValue: "active"
    },
    ...timestamps
  });

  // 5. PURCHASING GROUPS
  await queryInterface.createTable("purchasing_groups", {
    id,
    name: { type: DataTypes.STRING(190), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    product_id: fk("products"),
    cooperative_id: fk("cooperatives", true),
    leader_id: fk("users"),
    status: {
      type: DataTypes.ENUM("open", "ordered", "completed", "cancelled"),
      allowNull: false,
      defaultValue: "open"
    },
    regular_price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    bulk_price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    target_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    max_units_per_member: {
      type: DataTypes.SMALLINT.UNSIGNED,
      allowNull: false,
      defaultValue: 1
    },
    visibility: {
      type: DataTypes.ENUM("everyone", "cooperative_members"),
      allowNull: false,
      defaultValue: "everyone"
    },
    join_policy: {
      type: DataTypes.ENUM("everyone", "cooperative_members"),
      allowNull: false,
      defaultValue: "everyone"
    },
    contribution_mode: {
      type: DataTypes.ENUM("flexible", "scheduled", "suggested"),
      allowNull: false,
      defaultValue: "flexible"
    },
    installment_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
    installment_frequency: {
      type: DataTypes.ENUM("weekly", "biweekly", "monthly"),
      allowNull: true
    },
    schedule_start_date: { type: DataTypes.DATEONLY, allowNull: true },
    payment_deadline: { type: DataTypes.DATEONLY, allowNull: true },
    withdrawals_allowed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    withdrawal_cutoff_date: { type: DataTypes.DATEONLY, allowNull: true },
    penalty_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    platform_penalty_percent: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0
    },
    replacement_period_days: {
      type: DataTypes.SMALLINT.UNSIGNED,
      allowNull: false,
      defaultValue: 0
    },
    expected_delivery_date: { type: DataTypes.DATEONLY, allowNull: true },
    ...timestamps
  });

  // 6. GROUP MEMBERS
  await queryInterface.createTable("group_members", {
    id,
    group_id: fk("purchasing_groups"),
    user_id: fk("users", true),
    full_name: { type: DataTypes.STRING(150), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: true },
    quantity: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1
    },
    amount_due: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM("active", "withdrawing", "withdrawn"),
      allowNull: false,
      defaultValue: "active"
    },
    added_by: fk("users", true),
    terms_accepted_at: { type: DataTypes.DATE, allowNull: true },
    joined_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    left_at: { type: DataTypes.DATE, allowNull: true },
    ...timestamps
  });

  // 7. WITHDRAWAL REQUESTS
  await queryInterface.createTable("withdrawal_requests", {
    id,
    group_member_id: fk("group_members"),
    reason: { type: DataTypes.STRING(500), allowNull: true },
    status: {
      type: DataTypes.ENUM(
        "requested", "rejected", "awaiting_replacement",
        "completed", "cancelled"
      ),
      allowNull: false,
      defaultValue: "requested"
    },
    requested_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    decided_by: fk("users", true),
    decided_at: { type: DataTypes.DATE, allowNull: true },
    decision_note: { type: DataTypes.STRING(500), allowNull: true },
    after_cutoff: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    replacement_deadline: { type: DataTypes.DATE, allowNull: true },
    replacement_member_id: fk("group_members", true),
    penalty_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    platform_share: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    group_share: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    penalty_waived: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    refund_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    ...timestamps
  });

  // 8. CONTRIBUTIONS
  await queryInterface.createTable("contributions", {
    id,
    group_member_id: fk("group_members"),
    type: {
      type: DataTypes.ENUM("payment", "refund"),
      allowNull: false,
      defaultValue: "payment"
    },
    reason: {
      type: DataTypes.ENUM("withdrawal", "surplus", "shortfall", "other"),
      allowNull: true
    },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    method: {
      type: DataTypes.ENUM("bank_transfer", "cash", "pos", "other"),
      allowNull: false
    },
    reference: { type: DataTypes.STRING(80), allowNull: true },
    reference_key: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true
    },
    idempotency_key: {
      type: DataTypes.STRING(64),
      allowNull: true,
      unique: true
    },
    payment_date: { type: DataTypes.DATEONLY, allowNull: false },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    status: {
      type: DataTypes.ENUM("pending", "confirmed", "rejected"),
      allowNull: false,
      defaultValue: "pending"
    },
    submitted_by: fk("users"),
    verified_by: fk("users", true),
    verified_at: { type: DataTypes.DATE, allowNull: true },
    rejection_reason: { type: DataTypes.STRING(300), allowNull: true },
    withdrawal_request_id: fk("withdrawal_requests", true),
    ...timestamps
  });

  // 9. ORDERS
  await queryInterface.createTable("orders", {
    id,
    group_id: {
      ...fk("purchasing_groups"),
      unique: true
    },
    reference: { type: DataTypes.STRING(30), allowNull: true, unique: true },
    supplier_name: { type: DataTypes.STRING(190), allowNull: false },
    supplier_contact: { type: DataTypes.STRING(190), allowNull: true },
    quantity_ordered: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    expected_total_cost: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    actual_total_cost: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM(
        "placed", "processing", "shipped",
        "received", "completed", "cancelled"
      ),
      allowNull: false,
      defaultValue: "placed"
    },
    expected_delivery_date: { type: DataTypes.DATEONLY, allowNull: true },
    pickup_location: { type: DataTypes.STRING(300), allowNull: false },
    choice_deadline: { type: DataTypes.DATE, allowNull: true },
    received_at: { type: DataTypes.DATE, allowNull: true },
    reconciled_at: { type: DataTypes.DATE, allowNull: true },
    reconciliation_note: { type: DataTypes.STRING(500), allowNull: true },
    placed_by: fk("users"),
    notes: { type: DataTypes.STRING(500), allowNull: true },
    ...timestamps
  });

  // 10. DELIVERIES
  await queryInterface.createTable("deliveries", {
    id,
    order_id: fk("orders"),
    group_member_id: fk("group_members"),
    quantity_expected: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    quantity_received: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0
    },
    quantity_damaged: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0
    },
    quantity_missing: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0
    },
    shortfall_resolution: {
      type: DataTypes.ENUM("none", "awaiting_supplier", "refunded"),
      allowNull: false,
      defaultValue: "none"
    },
    method: {
      type: DataTypes.ENUM("pickup", "delivery"),
      allowNull: false,
      defaultValue: "pickup"
    },
    method_chosen: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    delivery_address: { type: DataTypes.STRING(400), allowNull: true },
    recipient_phone: { type: DataTypes.STRING(20), allowNull: true },
    delivery_fee: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    fee_status: {
      type: DataTypes.ENUM("none", "unpaid", "paid"),
      allowNull: false,
      defaultValue: "none"
    },
    fee_reference: { type: DataTypes.STRING(80), allowNull: true },
    fee_paid_at: { type: DataTypes.DATE, allowNull: true },
    status: {
      type: DataTypes.ENUM(
        "pending", "ready", "out_for_delivery", "completed", "cancelled"
      ),
      allowNull: false,
      defaultValue: "pending"
    },
    agent_id: fk("users", true),
    completed_at: { type: DataTypes.DATE, allowNull: true },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    ...timestamps
  });

  // INDEXES
  await queryInterface.addIndex("cooperative_members",
    ["cooperative_id", "user_id"], { unique: true });
  await queryInterface.addIndex("cooperative_members", ["user_id"]);

  await queryInterface.addIndex("products", ["name"]);
  await queryInterface.addIndex("products", ["category", "status"]);

  await queryInterface.addIndex("purchasing_groups", ["product_id", "status"]);
  await queryInterface.addIndex("purchasing_groups", ["leader_id"]);
  await queryInterface.addIndex("purchasing_groups", ["cooperative_id"]);
  await queryInterface.addIndex("purchasing_groups", ["status", "visibility"]);

  await queryInterface.addIndex("group_members",
    ["group_id", "user_id"], { unique: true });
  await queryInterface.addIndex("group_members", ["user_id"]);
  await queryInterface.addIndex("group_members", ["group_id", "status"]);
  await queryInterface.addIndex("group_members", ["group_id", "phone"]);

  await queryInterface.addIndex("withdrawal_requests",
    ["group_member_id", "status"]);
  await queryInterface.addIndex("withdrawal_requests",
    ["replacement_member_id"], { unique: true });

  await queryInterface.addIndex("contributions",
    ["group_member_id", "status"]);
  await queryInterface.addIndex("contributions", ["status"]);

  await queryInterface.addIndex("orders", ["status"]);

  await queryInterface.addIndex("deliveries",
    ["order_id", "group_member_id"], { unique: true });
  await queryInterface.addIndex("deliveries", ["agent_id", "status"]);
}

export async function down(queryInterface) {
  await queryInterface.dropTable("deliveries");
  await queryInterface.dropTable("orders");
  await queryInterface.dropTable("contributions");
  await queryInterface.dropTable("withdrawal_requests");
  await queryInterface.dropTable("group_members");
  await queryInterface.dropTable("purchasing_groups");
  await queryInterface.dropTable("products");
  await queryInterface.dropTable("cooperative_members");
  await queryInterface.dropTable("cooperatives");
  await queryInterface.dropTable("users");
}
