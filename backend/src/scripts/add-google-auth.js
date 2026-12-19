
import sequelize from "../config/database.js";

async function run() {
  await sequelize.authenticate();

  const qi = sequelize.getQueryInterface();
  const columns = await qi.describeTable("users");

  if (!columns.google_id) {
    await sequelize.query(
      "ALTER TABLE users ADD COLUMN google_id VARCHAR(64) NULL AFTER password_hash"
    );
    console.log("+ added users.google_id");
  } else {
    console.log("= users.google_id already exists");
  }

  if (!columns.google_linked_at) {
    await sequelize.query(
      "ALTER TABLE users ADD COLUMN google_linked_at DATETIME NULL AFTER google_id"
    );
    console.log("+ added users.google_linked_at");
  } else {
    console.log("= users.google_linked_at already exists");
  }

  const indexes = await qi.showIndex("users");

  if (!indexes.some((i) => i.name === "users_google_id_unique")) {
    await sequelize.query(
      "CREATE UNIQUE INDEX users_google_id_unique ON users (google_id)"
    );
    console.log("+ added unique index users_google_id_unique");
  } else {
    console.log("= unique index already exists");
  }

  if (
    columns.password_hash &&
    columns.password_hash.allowNull === false
  ) {
    await sequelize.query(
      "ALTER TABLE users MODIFY password_hash VARCHAR(255) NULL"
    );
    console.log("+ users.password_hash is now nullable");
  } else {
    console.log("= users.password_hash already nullable");
  }

  console.log("Google auth migration complete.");
}

run()
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelize.close();
  });
