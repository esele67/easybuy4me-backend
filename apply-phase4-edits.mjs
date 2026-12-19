// Run once from the project root: node apply-phase4-edits.mjs
// Changes two large files. Nothing is written unless every change can be made.
import { readFileSync, writeFileSync } from "node:fs";

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Matches the text whatever its line breaks and indentation are.
const loose = (text) => new RegExp(text.trim().split(/\s+/).map(escape).join("\\s*"));

const files = {
  "frontend/src/pages/admin/Dashboard.jsx": [
    ["Banknote,", ""],
    ['{ key: "purchaseCosts", name: "Purchase costs", color: CHART_COLORS.purchaseCosts },', ""],
    ["const purchaseCosts = Number( financialData?.totals?.actualPurchaseCosts || 0 );", ""],
    ["const net = contributions - purchaseCosts - refunds;", "const net = contributions - refunds;"],
    ['{ name: "Purchase costs", value: purchaseCosts, color: CHART_COLORS.purchaseCosts, },', ""],
    ["return { contributions, purchaseCosts, refunds,", "return { contributions, refunds,"],
    ['<StatTile index={1} icon={NairaIcon} label="Actual purchase costs" amount={financial.purchaseCosts} note={`${percentOf( financial.purchaseCosts, financial.contributions )}% of contributions`} />', ""],
    ["icon={Banknote}", "icon={NairaIcon}"],
    ['note="After costs and refunds"', 'note="After refunds"'],
    ["Confirmed member payments, refunds and actual purchase costs", "Confirmed member payments and refunds"],
    ['<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"> <StatTile', '<div className="grid gap-3 sm:grid-cols-3">\n                <StatTile'],
  ],
  "frontend/src/pages/member/Contributions.jsx": [
    ["{formatCurrency(item.amount)}", '{item.type === "refund" && "Refund: "}\n                        {formatCurrency(item.amount)}'],
  ],
};

const results = [];
const missing = [];

for (const [path, edits] of Object.entries(files)) {
  const original = readFileSync(path, "utf8");
  let text = original;
  for (const [find, replace] of edits) {
    const pattern = loose(find);
    if (!pattern.test(text)) missing.push(`${path}: ${find.slice(0, 60)}`);
    else text = text.replace(pattern, () => replace);
  }
  results.push([path, text]);
}

if (missing.length) {
  console.error(`Nothing was changed. Could not find:\n${missing.join("\n")}`);
  process.exit(1);
}

for (const [path, text] of results) {
  writeFileSync(path, text);
  console.log(`Updated ${path}`);
}