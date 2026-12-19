import { DataTypes } from "sequelize";
import { sequelize } from "./index.js";

const id = { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
const big = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });
const options = (tableName) => ({ tableName, timestamps: true, underscored: true });

export const Notification = sequelize.define("Notification", {
  id,
  user_id: big(),
  group_id: big(true),
  title: { type: DataTypes.STRING(150), allowNull: false },
  message: { type: DataTypes.STRING(500), allowNull: false },
  dedupe_key: { type: DataTypes.STRING(100), allowNull: false },
  read_at: { type: DataTypes.DATE },
}, options("notifications"));

export const ExtensionRequest = sequelize.define("ExtensionRequest", {
  id,
  group_id: big(),
  requested_by: big(),
  current_deadline: { type: DataTypes.DATEONLY },
  requested_date: { type: DataTypes.DATEONLY, allowNull: false },
  reason: { type: DataTypes.STRING(500), allowNull: false },
  status: { type: DataTypes.ENUM("pending", "approved", "rejected"), defaultValue: "pending" },
  decided_by: big(true),
  decided_at: { type: DataTypes.DATE },
  decision_note: { type: DataTypes.STRING(500) },
}, options("extension_requests"));

export const AppSetting = sequelize.define("AppSetting", {
  id,
  name: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  value: { type: DataTypes.STRING(500), allowNull: false },
}, options("app_settings"));