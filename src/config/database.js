
import { Sequelize } from "sequelize";
import { env } from "./env.js";
import fs from "fs";
import path from "path";

const certificatePath = path.resolve(process.cwd(), env.CA);

const sequelize = new Sequelize(
  env.DB_NAME,
  env.DB_USER,
  env.DB_PASSWORD,
  {
    host: env.DB_HOST,
    port: env.DB_PORT,
    dialect: "mysql",
    logging: env.NODE_ENV === "development" ? console.log : false,

    dialectOptions: {
      ssl: {
        ca: fs.readFileSync(certificatePath),
        rejectUnauthorized: true,
      },
    },

    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },

    define: {
      timestamps: true,
      underscored: true,
    },
  }
);

export default sequelize;
