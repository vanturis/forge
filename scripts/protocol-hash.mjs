// Fingerprint of everything window and sidecar say to each other (packages/protocol/src without tests).
// Built into both. After an update that keeps it, the new window can go on with the running sidecar, so
// working sessions are not interrupted. Printed when run directly, for update.json of the small update.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function protocolHash() {
  const dir = path.resolve(import.meta.dirname, "../packages/protocol/src");
  const files = readdirSync(dir, { recursive: true })
    .map((f) => String(f).replaceAll("\\", "/"))
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .sort();
  const hash = createHash("sha256");
  // Line endings differ between checkouts.
  for (const f of files) hash.update(`${f}\0${readFileSync(path.join(dir, f), "utf8").replaceAll("\r\n", "\n")}\0`);
  return hash.digest("hex").slice(0, 16);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(protocolHash());
