import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const source = path.resolve("public/logo.png");
const outDir = path.resolve("public/icons");

// The logo has a white background, so the icons use white as well.
const BACKGROUND = "#ffffff";

if (!fs.existsSync(source)) {
  console.error("public/logo.png was not found.");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

// size: icon size. logoShare: how much of the icon the logo fills.
// Maskable icons need extra padding so phones can crop them into circles.
async function makeIcon(file, size, logoShare) {
  const inner = Math.round(size * logoShare);

  const logo = await sharp(source)
    .resize(inner, inner, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 0 },
    })
    .toBuffer();

  await sharp({
    create: { width: size, height: size, channels: 4, background: BACKGROUND },
  })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(path.join(outDir, file));

  console.log(`Created public/icons/${file}`);
}

await makeIcon("icon-192.png", 192, 0.82);
await makeIcon("icon-512.png", 512, 0.82);
await makeIcon("maskable-512.png", 512, 0.6);
await makeIcon("apple-touch-icon.png", 180, 0.82);