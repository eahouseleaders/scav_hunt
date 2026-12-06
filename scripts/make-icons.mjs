// Rasterise the EA mark into the PNG sizes iOS/Android need for "Add to Home Screen".
// Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const svg = await readFile(new URL("../public/ea-mark.svg", import.meta.url));
const sizes = [
  { name: "apple-touch-icon.png", size: 180, pad: 0.18 },
  { name: "icon-192.png", size: 192, pad: 0.18 },
  { name: "icon-512.png", size: 512, pad: 0.18 },
  { name: "icon-512-maskable.png", size: 512, pad: 0.28 }, // extra safe zone for Android masks
];
for (const { name, size, pad } of sizes) {
  const inner = Math.round(size * (1 - 2 * pad));
  const mark = await sharp(svg).resize({ height: inner, fit: "inside" }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: "#ffffff" } })
    .composite([{ input: mark, gravity: "centre" }])
    .png()
    .toFile(fileURLToPath(new URL(`../public/${name}`, import.meta.url)));
  console.log("wrote", name);
}
