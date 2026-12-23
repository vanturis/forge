// Renders the picture of the app window (src/assets/shots/start-<lang>-1600.webp) for the link previews and the
// structured data from the README screenshots (.github/assets/screenshots, 2880 x 1800 at pixel density 2).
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

const SHOTS = { start: { cut: [0, 0, 1440, 900], widths: [1600] } };

for (const lang of ["de", "en"]) {
  for (const [name, { cut, widths }] of Object.entries(SHOTS)) {
    const [left, top, width, height] = cut.map((v) => v * 2);
    const file = readFileSync(`${source}${lang === "en" ? "en/" : ""}${name}.webp`);
    for (const w of widths) {
      const info = await sharp(file)
        .extract({ left, top, width, height })
        .resize(w, undefined, { kernel: "lanczos3" })
        .webp({ quality: 84, smartSubsample: true })
        .toFile(`${out}${name}-${lang}-${w}.webp`);
      console.log(`${name}-${lang}-${w}.webp`, `${info.width} x ${info.height}`, `${Math.round(info.size / 1024)} KB`);
    }
  }
}
