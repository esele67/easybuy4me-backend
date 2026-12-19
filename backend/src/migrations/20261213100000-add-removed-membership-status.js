const column = (values) =>
  `ALTER TABLE group_members MODIFY status ENUM(${values}) NOT NULL DEFAULT 'active'`;

export async function up(queryInterface) {
  await queryInterface.sequelize.query(column("'active','withdrawing','withdrawn','removed'"));
}

export async function down(queryInterface) {
  await queryInterface.sequelize.query(
    "UPDATE group_members SET status = 'withdrawn' WHERE status = 'removed'"
  );
  await queryInterface.sequelize.query(column("'active','withdrawing','withdrawn'"));
}