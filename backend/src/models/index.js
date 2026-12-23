import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const id = {
  type: DataTypes.BIGINT.UNSIGNED,
  primaryKey: true,
  autoIncrement: true
};

const money = {
  type: DataTypes.DECIMAL(14, 2)
};

const defineOptions = (tableName) => ({
  tableName,
  timestamps: true,
  underscored: true
});

// 1. USERS
export const User = sequelize.define("User", {
  id,
  full_name: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(190),
    allowNull: false,
    unique: true,
    set(value) {
      this.setDataValue("email", value?.trim().toLowerCase());
    }
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: true,
    unique: true
  },
  // Nullable: Google-only accounts have no password.
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  google_id: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  google_linked_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // SHA-256 of the emailed reset token. The raw token is never stored.
  password_reset_token_hash: {
    type: DataTypes.CHAR(64),
    allowNull: true
  },
  password_reset_expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // Sessions issued before this moment are rejected.
  password_changed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // Set once the owner has proven control of the email address.
  email_verified_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  role: {
    type: DataTypes.ENUM(
      "super_admin",
      "admin",
      "member",
      "group_leader",
      "cooperative_manager",
      "delivery_agent"
    ),
    allowNull: false,
    defaultValue: "member"
  },
  status: {
    type: DataTypes.ENUM("active", "suspended"),
    allowNull: false,
    defaultValue: "active"
  },
  bank_name: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  account_name: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  account_number: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  profile_picture_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  // Cloudinary id of the picture above, needed to delete or replace it.
  profile_picture_public_id: {
    type: DataTypes.STRING(255),
    allowNull: true
  }
}, {
  ...defineOptions("users"),
  indexes: [
    { unique: true, name: "users_google_id_unique", fields: ["google_id"] },
    { name: "users_password_reset_token_hash_idx", fields: ["password_reset_token_hash"] }
  ],
  defaultScope: {
    attributes: {
      exclude: [
        "password_hash",
        "google_id",
        "password_reset_token_hash",
        "password_reset_expires_at",
        "profile_picture_public_id"
      ]
    }
  }
});

// 2. COOPERATIVES
export const Cooperative = sequelize.define("Cooperative", {
  id,
  name: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  org_type: {
    type: DataTypes.ENUM(
      "staff_cooperative",
      "community_association",
      "farmers_cooperative",
      "religious_body",
      "trade_association",
      "other"
    ),
    allowNull: false
  },
  location: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  manager_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM("active", "inactive"),
    allowNull: false,
    defaultValue: "active"
  }
}, defineOptions("cooperatives"));

// 3. COOPERATIVE MEMBERS
export const CooperativeMember = sequelize.define("CooperativeMember", {
  id,
  cooperative_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  user_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  full_name: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM("active", "removed"),
    allowNull: false,
    defaultValue: "active"
  }
}, {
  ...defineOptions("cooperative_members"),
  indexes: [
    { unique: true, fields: ["cooperative_id", "user_id"] },
    { fields: ["user_id"] }
  ]
});

// 4. PRODUCTS
export const Product = sequelize.define("Product", {
  id,
  name: {
    type: DataTypes.STRING(190),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  sku: {
    type: DataTypes.STRING(40),
    allowNull: true,
    unique: true
  },
  category: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  image_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  unit: {
    type: DataTypes.ENUM(
      "piece",
      "bag",
      "kg",
      "litre",
      "carton",
      "jerrycan",
      "pack",
      "set",
      "bundle",
      "crate"
    ),
    allowNull: false
  },
  regular_price: {
    ...money,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM("active", "inactive"),
    allowNull: false,
    defaultValue: "active"
  }
}, {
  ...defineOptions("products"),
  indexes: [
    { fields: ["name"] },
    { fields: ["category", "status"] }
  ]
});

// 5. PURCHASING GROUPS
export const PurchasingGroup = sequelize.define("PurchasingGroup", {
  id,
  name: {
    type: DataTypes.STRING(190),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  product_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  cooperative_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  leader_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM("open", "ordered", "completed", "cancelled"),
    allowNull: false,
    defaultValue: "open"
  },
  regular_price: {
    ...money,
    allowNull: false
  },
  bulk_price: {
    ...money,
    allowNull: false
  },
  target_quantity: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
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
  installment_amount: {
    ...money,
    allowNull: true
  },
  installment_frequency: {
    type: DataTypes.ENUM("weekly", "biweekly", "monthly"),
    allowNull: true
  },
  schedule_start_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  payment_deadline: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  withdrawals_allowed: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  withdrawal_cutoff_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  penalty_amount: {
    ...money,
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
  expected_delivery_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  terms_text: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  cancellation_reason: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  cancelled_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  cancelled_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // A leader's new group waits here until an admin sets its price and approves it.
  // Groups that existed before this feature are "approved".
  approval_status: {
    type: DataTypes.ENUM("pending", "approved", "rejected"),
    allowNull: false,
    defaultValue: "approved"
  },
  approval_note: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  approved_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  approved_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
},
{
  ...defineOptions("purchasing_groups"),
  indexes: [
    { fields: ["product_id", "status"] },
    { fields: ["leader_id"] },
    { fields: ["cooperative_id"] },
    { fields: ["status", "visibility"] }
  ]
});

// 6. GROUP MEMBERS
export const GroupMember = sequelize.define("GroupMember", {
  id,
  group_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  user_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  full_name: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  quantity: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    defaultValue: 1
  },
  amount_due: {
    ...money,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM("active", "withdrawing", "withdrawn", "removed"),
    allowNull: false,
    defaultValue: "active"
  },
  added_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  terms_accepted_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  joined_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  left_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  ...defineOptions("group_members"),
  indexes: [
    { unique: true, fields: ["group_id", "user_id"] },
    { fields: ["user_id"] },
    { fields: ["group_id", "status"] },
    { fields: ["group_id", "phone"] }
  ]
});

// 7. CONTRIBUTIONS
export const Contribution = sequelize.define("Contribution", {
  id,
  group_member_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  type: {
    type: DataTypes.ENUM("payment", "refund"),
    allowNull: false,
    defaultValue: "payment"
  },
  reason: {
    type: DataTypes.ENUM("withdrawal", "surplus", "shortfall", "other"),
    allowNull: true
  },
  amount: {
    ...money,
    allowNull: false
  },
  method: {
    type: DataTypes.ENUM("bank_transfer", "cash", "pos", "other", "paystack"),
    allowNull: false
  },
  reference: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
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
  payment_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  notes: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM("pending", "confirmed", "rejected", "failed", "abandoned"),
    allowNull: false,
    defaultValue: "pending"
  },
  submitted_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  verified_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  verified_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  rejection_reason: {
    type: DataTypes.STRING(300),
    allowNull: true
  },
  withdrawal_request_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  delivery_adjustment_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  // Paystack
  paystack_reference: {
    type: DataTypes.STRING(100),
    allowNull: true,
    unique: true
  },
  paystack_transaction_id: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  paystack_authorization_url: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  paystack_channel: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  gateway_response: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  paid_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // Receipt
  receipt_number: {
    type: DataTypes.STRING(40),
    allowNull: true,
    unique: true
  },
  receipt_generated_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  receipt_error: {
    type: DataTypes.STRING(255),
    allowNull: true
  }
}, {
  ...defineOptions("contributions"),
  indexes: [
    { fields: ["group_member_id", "status"] },
    { fields: ["status"] }
  ]
});

// 8. ORDERS
export const Order = sequelize.define("Order", {
  id,
  group_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  group_member_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  active_membership_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true,
    unique: true
  },
  cancellation_type: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  cancel_reason: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  fee_refund_amount: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  fee_refund_reference: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  fee_refunded_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  product_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  reference: {
    type: DataTypes.STRING(30),
    allowNull: true,
    unique: true
  },
 
  quantity_ordered: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
  expected_total_cost: {
    ...money,
    allowNull: false
  },
  actual_total_cost: {
    ...money,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM(
      "placed",
      "processing",
      "shipped",
      "received",
      "completed",
      "cancelled"
    ),
    allowNull: false,
    defaultValue: "placed"
  },
  expected_delivery_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  pickup_location: {
    type: DataTypes.STRING(300),
    allowNull: false
  },
  choice_deadline: {
    type: DataTypes.DATE,
    allowNull: true
  },
  received_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  reconciled_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  reconciliation_note: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  placed_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  notes: {
    type: DataTypes.STRING(500),
    allowNull: true
  }
}, {
  ...defineOptions("orders"),
  indexes: [{ fields: ["status"] }]
});

// 9. DELIVERIES
export const Delivery = sequelize.define("Delivery", {
  id,
  order_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  group_member_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  quantity_expected: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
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
  delivery_address: {
    type: DataTypes.STRING(400),
    allowNull: true
  },
  recipient_phone: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  delivery_fee: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  fee_status: {
    type: DataTypes.ENUM("none", "unpaid", "paid"),
    allowNull: false,
    defaultValue: "none"
  },
  fee_reference: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  fee_paid_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // Admin's operational confirmation, separate from Paystack verification.
  fee_confirmed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  fee_confirmed_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM(
      "pending",
      "ready",
      "out_for_delivery",
      "completed",
      "cancelled",
      "issue_reported"
    ),
    allowNull: false,
    defaultValue: "pending"
  },
  agent_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // The customer's own "Confirm Goods Received".
  received_confirmed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  received_confirmed_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  // Every complaint and how it was resolved, oldest first.
  issue_history: {
    type: DataTypes.JSON,
    allowNull: true,
    get() {
      const value = this.getDataValue("issue_history");
      if (typeof value !== "string") return value || [];
      try {
        return JSON.parse(value) || [];
      } catch {
        return [];
      }
    }
  },
  notes: {
    type: DataTypes.STRING(500),
    allowNull: true
  }
}, {
  ...defineOptions("deliveries"),
  indexes: [
    { unique: true, fields: ["order_id", "group_member_id"] },
    { fields: ["agent_id", "status"] }
  ]
});

// DELIVERY FEE PAYMENTS: one row per Paystack attempt. Kept apart from
// contributions so group money calculations are unaffected.
export const DeliveryFeePayment = sequelize.define("DeliveryFeePayment", {
  id,
  delivery_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  user_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  amount: {
    ...money,
    allowNull: false
  },
  reference: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  status: {
    type: DataTypes.ENUM("pending", "success", "failed", "abandoned", "unapplied"),
    allowNull: false,
    defaultValue: "pending"
  },
  authorization_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  transaction_id: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  channel: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  gateway_response: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  problem: {
    type: DataTypes.STRING(300),
    allowNull: true
  },
  paid_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  verified_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  ...defineOptions("delivery_fee_payments"),
  indexes: [
    { fields: ["delivery_id", "status"] },
    { fields: ["status", "expires_at"] }
  ]
});

// DELIVERY ADJUSTMENTS
export const DeliveryAdjustment = sequelize.define("DeliveryAdjustment", {
  id,
  delivery_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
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
  member_refund_amount: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  notes: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  recorded_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  }
}, {
  ...defineOptions("delivery_adjustments"),
  indexes: [
    { fields: ["delivery_id", "type"] },
    { fields: ["recorded_by"] }
  ]
});

// ORDER RECONCILIATIONS
export const OrderReconciliation = sequelize.define("OrderReconciliation", {
  id,
  order_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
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
  confirmed_member_payments: { ...money, allowNull: false },
  confirmed_member_refunds: { ...money, allowNull: false },
  member_refunds_outstanding: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  actual_supplier_cost: { ...money, allowNull: false },
  delivery_fees_collected: { ...money, allowNull: false },
  delivery_fees_outstanding: { ...money, allowNull: false },
  group_surplus: { ...money, allowNull: false },
  group_shortfall: { ...money, allowNull: false },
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
    allowNull: false
  },
  finalized_at: {
    type: DataTypes.DATE,
    allowNull: false
  }
}, {
  ...defineOptions("order_reconciliations"),
  indexes: [
    {
      unique: true,
      fields: ["order_id", "revision"]
    },
    { fields: ["finalized_by"] }
  ]
});

// 10. WITHDRAWAL REQUESTS
export const WithdrawalRequest = sequelize.define("WithdrawalRequest", {
  id,
  group_member_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false
  },
  reason: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM(
      "requested",
      "rejected",
      "awaiting_replacement",
      "completed",
      "cancelled"
    ),
    allowNull: false,
    defaultValue: "requested"
  },
  requested_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  decided_by: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true
  },
  decided_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  decision_note: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  after_cutoff: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  after_full_payment: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  replacement_deadline: {
    type: DataTypes.DATE,
    allowNull: true
  },
  replacement_member_id: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true,
    unique: true
  },
  penalty_amount: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  platform_share: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  group_share: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  penalty_waived: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  refund_amount: {
    ...money,
    allowNull: false,
    defaultValue: 0
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  ...defineOptions("withdrawal_requests"),
  indexes: [
    { fields: ["group_member_id", "status"] }
  ]
});

// ASSOCIATIONS

// Users
User.hasMany(Cooperative, {
  foreignKey: "manager_id",
  as: "managedCooperatives"
});
Cooperative.belongsTo(User, {
  foreignKey: "manager_id",
  as: "manager"
});

User.hasMany(CooperativeMember, {
  foreignKey: "user_id",
  as: "cooperativeMemberships"
});
CooperativeMember.belongsTo(User, {
  foreignKey: "user_id",
  as: "user"
});

User.hasMany(PurchasingGroup, {
  foreignKey: "leader_id",
  as: "ledGroups"
});
PurchasingGroup.belongsTo(User, {
  foreignKey: "leader_id",
  as: "leader"
});

User.hasMany(GroupMember, {
  foreignKey: "user_id",
  as: "groupMemberships"
});
GroupMember.belongsTo(User, {
  foreignKey: "user_id",
  as: "user"
});

User.hasMany(GroupMember, {
  foreignKey: "added_by",
  as: "manuallyAddedMembers"
});
GroupMember.belongsTo(User, {
  foreignKey: "added_by",
  as: "addedBy"
});

User.hasMany(Contribution, {
  foreignKey: "submitted_by",
  as: "submittedContributions"
});
Contribution.belongsTo(User, {
  foreignKey: "submitted_by",
  as: "submitter"
});

User.hasMany(Contribution, {
  foreignKey: "verified_by",
  as: "verifiedContributions"
});
Contribution.belongsTo(User, {
  foreignKey: "verified_by",
  as: "verifier"
});

User.hasMany(Order, {
  foreignKey: "placed_by",
  as: "placedOrders"
});
Order.belongsTo(User, {
  foreignKey: "placed_by",
  as: "placedBy"
});

User.hasMany(Delivery, {
  foreignKey: "agent_id",
  as: "assignedDeliveries"
});
Delivery.belongsTo(User, {
  foreignKey: "agent_id",
  as: "agent"
});

User.hasMany(WithdrawalRequest, {
  foreignKey: "decided_by",
  as: "decidedWithdrawals"
});
WithdrawalRequest.belongsTo(User, {
  foreignKey: "decided_by",
  as: "decidedBy"
});

// Cooperatives
Cooperative.hasMany(CooperativeMember, {
  foreignKey: "cooperative_id",
  as: "members"
});
CooperativeMember.belongsTo(Cooperative, {
  foreignKey: "cooperative_id",
  as: "cooperative"
});

Cooperative.hasMany(PurchasingGroup, {
  foreignKey: "cooperative_id",
  as: "purchasingGroups"
});
PurchasingGroup.belongsTo(Cooperative, {
  foreignKey: "cooperative_id",
  as: "cooperative"
});

// Products and groups
Product.hasMany(PurchasingGroup, {
  foreignKey: "product_id",
  as: "purchasingGroups"
});
PurchasingGroup.belongsTo(Product, {
  foreignKey: "product_id",
  as: "product"
});

// Purchasing groups and members
PurchasingGroup.hasMany(GroupMember, {
  foreignKey: "group_id",
  as: "members"
});
GroupMember.belongsTo(PurchasingGroup, {
  foreignKey: "group_id",
  as: "group"
});

// Member financial records
GroupMember.hasMany(Contribution, {
  foreignKey: "group_member_id",
  as: "contributions"
});
Contribution.belongsTo(GroupMember, {
  foreignKey: "group_member_id",
  as: "groupMember"
});

GroupMember.hasMany(WithdrawalRequest, {
  foreignKey: "group_member_id",
  as: "withdrawalRequests"
});
WithdrawalRequest.belongsTo(GroupMember, {
  foreignKey: "group_member_id",
  as: "groupMember"
});

GroupMember.hasMany(WithdrawalRequest, {
  foreignKey: "replacement_member_id",
  as: "replacementFor"
});
WithdrawalRequest.belongsTo(GroupMember, {
  foreignKey: "replacement_member_id",
  as: "replacementMember"
});

// Orders and deliveries
PurchasingGroup.hasMany(Order, {
  foreignKey: "group_id",
  as: "orders"
});
Order.belongsTo(PurchasingGroup, {
  foreignKey: "group_id",
  as: "group"
});

Order.hasMany(Delivery, {
  foreignKey: "order_id",
  as: "deliveries"
});
Delivery.belongsTo(Order, {
  foreignKey: "order_id",
  as: "order"
});

GroupMember.hasMany(Delivery, {
  foreignKey: "group_member_id",
  as: "deliveries"
});
Delivery.belongsTo(GroupMember, {
  foreignKey: "group_member_id",
  as: "groupMember"
});

// Delivery fee payments
Delivery.hasMany(DeliveryFeePayment, {
  foreignKey: "delivery_id",
  as: "feePayments",
  constraints: false
});
DeliveryFeePayment.belongsTo(Delivery, {
  foreignKey: "delivery_id",
  as: "delivery",
  constraints: false
});
Delivery.belongsTo(User, {
  foreignKey: "fee_confirmed_by",
  as: "feeConfirmedBy",
  constraints: false
});

Delivery.belongsTo(User, {
  foreignKey: "received_confirmed_by",
  as: "receiptConfirmedBy",
  constraints: false
});

// Delivery adjustments
Delivery.hasMany(DeliveryAdjustment, {
  foreignKey: "delivery_id",
  as: "adjustments"
});

DeliveryAdjustment.belongsTo(Delivery, {
  foreignKey: "delivery_id",
  as: "delivery"
});

User.hasMany(DeliveryAdjustment, {
  foreignKey: "recorded_by",
  as: "recordedDeliveryAdjustments"
});

DeliveryAdjustment.belongsTo(User, {
  foreignKey: "recorded_by",
  as: "recordedBy"
});

DeliveryAdjustment.hasMany(Contribution, {
  foreignKey: "delivery_adjustment_id",
  as: "memberRefundContributions"
});

Contribution.belongsTo(DeliveryAdjustment, {
  foreignKey: "delivery_adjustment_id",
  as: "deliveryAdjustment"
});

// Order reconciliations
Order.hasMany(OrderReconciliation, {
  foreignKey: "order_id",
  as: "reconciliations"
});

OrderReconciliation.belongsTo(Order, {
  foreignKey: "order_id",
  as: "order"
});

User.hasMany(OrderReconciliation, {
  foreignKey: "finalized_by",
  as: "finalizedReconciliations"
});

OrderReconciliation.belongsTo(User, {
  foreignKey: "finalized_by",
  as: "finalizedBy"
});

// Withdrawal refunds
WithdrawalRequest.hasMany(Contribution, {
  foreignKey: "withdrawal_request_id",
  as: "refundContributions"
});
Contribution.belongsTo(WithdrawalRequest, {
  foreignKey: "withdrawal_request_id",
  as: "withdrawalRequest"
});

export {
  sequelize
};

export default {
  sequelize,
  User,
  Cooperative,
  CooperativeMember,
  Product,
  PurchasingGroup,
  GroupMember,
  Contribution,
  Order,
  Delivery,
  DeliveryAdjustment,
  DeliveryFeePayment,
  OrderReconciliation,
  WithdrawalRequest
};
