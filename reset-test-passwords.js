import bcrypt from "bcryptjs";
import { sequelize, User } from "./src/models/index.js";

try {
  await sequelize.authenticate();

  const accounts = [
    { id: 1, password: "EasyBuyAdmin2026!" },
    { id: 2, password: "EasyBuyMember2026!" },
  ];

  for (const account of accounts) {
    const user = await User.findByPk(account.id);

    if (!user) throw new Error(`User ${account.id} not found`);

    user.password_hash = await bcrypt.hash(account.password, 12);
    await user.save();

    console.log(`Password reset successfully: ${user.email}`);
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
