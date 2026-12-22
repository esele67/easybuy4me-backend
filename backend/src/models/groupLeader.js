import { DataTypes } from "sequelize";
import { sequelize } from "./index.js";

const big = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });
const id = { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true };
const options = (tableName) => ({ tableName, timestamps: true, underscored: true });

// Immutable: a change to the terms always adds a new version.
export const GroupTerms = sequelize.define(
  "GroupTerms",
  {
    id,
    group_id: big(),
    version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    content_hash: { type: DataTypes.CHAR(64), allowNull: false },
    snapshot: {
      type: DataTypes.JSON,
      allowNull: false,
      // Some MySQL-compatible servers return JSON columns as text.
      get() {
        const value = this.getDataValue("snapshot");
        return typeof value === "string" ? JSON.parse(value) : value;
      },
    },
  },
  options("group_terms")
);

export const GroupTermsAcceptance = sequelize.define(
  "GroupTermsAcceptance",
  {
    id,
    terms_id: big(),
    group_id: big(),
    user_id: big(),
    accepted_at: { type: DataTypes.DATE, allowNull: false },
  },
  options("group_terms_acceptances")
);

// The group price an admin has set for a product.
export const ProductGroupPrice = sequelize.define(
  "ProductGroupPrice",
  {
    id,
    product_id: { ...big(), unique: true },
    price: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    set_by: big(true),
  },
  options("product_group_prices")
);
