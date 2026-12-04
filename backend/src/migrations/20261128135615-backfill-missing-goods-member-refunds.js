export async function up(queryInterface) {
  await queryInterface.sequelize.transaction(async (transaction) => {
    await queryInterface.sequelize.query(
      `
      UPDATE delivery_adjustments da
      INNER JOIN deliveries d
        ON d.id = da.delivery_id
      INNER JOIN group_members gm
        ON gm.id = d.group_member_id
      SET da.member_refund_amount =
        ROUND(
          (gm.amount_due / NULLIF(gm.quantity, 0)) * da.quantity,
          2
        )
      WHERE da.type = 'refund_for_missing'
        AND da.member_refund_amount = 0
        AND gm.quantity > 0
      `,
      { transaction }
    );
  });
}

export async function down() {}