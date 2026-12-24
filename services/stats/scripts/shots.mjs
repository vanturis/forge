// Renders the pictures of the app window (src/assets/shots/<name>-<lang>-1600.webp) for the docs and the structured
// data from the README screenshots (.github/assets/screenshots, 2880 x 1800 at pixel density 2).
// Run in services/stats after new README screenshots: node scripts/shots.mjs.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// sharp is no direct dependency; Next brings it along.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const source = fileURLToPath(new URL("../../../.github/assets/screenshots/", import.meta.url));
const out = fileURLToPath(new URL("../src/assets/shots/", import.meta.url));
mkdirSync(out, { recursive: true });

const SHOTS = ["start", "session", "split", "git", "providers", "design"];
const WIDTH = 1600;

for (const lang of ["de", "en"]) {
  for (const name of SHOTS) {
    const info = await sharp(readFileSync(`${source}${lang === "en" ? "en/" : ""}${name}.webp`))
      .resize(WIDTH, undefined, { kernel: "lanczos3" })
      .webp({ quality: 84, smartSubsample: true })
      .toFile(`${out}${name}-${lang}-${WIDTH}.webp`);
    console.log(`${name}-${lang}-${WIDTH}.webp`, `${info.width} x ${info.height}`, `${Math.round(info.size / 1024)} KB`);
  }
}
