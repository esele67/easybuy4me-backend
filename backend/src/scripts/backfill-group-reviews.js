import { sequelize, PurchasingGroup } from "../models/index.js";
import { evaluateGroup } from "../modules/purchasing-groups/services/group-review.service.js";

const groups = await PurchasingGroup.findAll({
  where: { status: "open" },
  attributes: ["id"],
});

for (const group of groups) {
  if (await evaluateGroup(group.id)) console.log(`Group #${group.id} is now pending review.`);
}

console.log(`Checked ${groups.length} open group(s).`);
await sequelize.close();