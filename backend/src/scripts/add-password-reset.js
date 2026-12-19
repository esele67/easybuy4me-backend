import sequelize from "../config/database.js";

async function run() {
  await sequelize.authenticate();

  const qi = sequelize.getQueryInterface();
  const columns = await qi.describeTable("users");

  if (!columns.google_id || !columns.google_linked_at) {
    throw new Error(
      "users.google_id / google_linked_at are missing. Run src/scripts/add-google-auth.js first."
    );
  }

  const additions = [
    ["password_reset_token_hash", "CHAR(64) NULL", "google_linked_at"],
    ["password_reset_expires_at", "DATETIME NULL", "password_reset_token_hash"],
    ["password_changed_at", "DATETIME NULL", "password_reset_expires_at"],
    ["email_verified_at", "DATETIME NULL", "password_changed_at"],
  ];

  for (const [name, definition, after] of additions) {
    if (!columns[name]) {
      await sequelize.query(
        `ALTER TABLE users ADD COLUMN ${name} ${definition} AFTER ${after}`
      );
      console.log(`+ added users.${name}`);
    } else {
      console.log(`= users.${name} already exists`);
    }
  }

  const indexes = await qi.showIndex("users");

  if (!indexes.some((i) => i.name === "users_password_reset_token_hash_idx")) {
    await sequelize.query(
      "CREATE INDEX users_password_reset_token_hash_idx ON users (password_reset_token_hash)"
    );
    console.log("+ added index users_password_reset_token_hash_idx");
  } else {
    console.log("= index users_password_reset_token_hash_idx already exists");
  }

  // Accounts already linked to Google had their email verified by Google.
  await sequelize.query(
    `UPDATE users
        SET email_verified_at = COALESCE(google_linked_at, created_at)
      WHERE google_id IS NOT NULL AND email_verified_at IS NULL`
  );
  console.log("+ marked Google-linked accounts as email-verified");

  console.log("Password reset migration complete.");
}

run()
  .catch((err) => {
    console.error("Migration failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());