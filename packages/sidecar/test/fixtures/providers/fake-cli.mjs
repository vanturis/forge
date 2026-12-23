// Plays a provider's tool for the tests: prints a recorded run, or does what FAKE_CLI says.
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const cfg = JSON.parse(process.env.FAKE_CLI ?? "{}");
if (cfg.argsFile) appendFileSync(cfg.argsFile, `${JSON.stringify({ args, cwd: process.cwd(), keys: Object.keys(process.env).filter((k) => /API_KEY/.test(k)) })}\n`);
if (args[0] === "--version") {
  console.log("fake 1.2.3");
  process.exit(0);
}
// Before anything below: these questions run in the tests' own folder and must not write there.
if (args[0] === "login") process.exit(cfg.signedOut ? 1 : 0);
if (args[0] === "debug") {
  console.log("{}");
  process.exit(0);
}
if (args[0] === "models") {
  console.log("Fetching available models...\nmodel-a\tModel A");
  process.exit(0);
}
let input = "";
for await (const d of process.stdin) input += d;
if (cfg.inputFile) writeFileSync(cfg.inputFile, input);
if (cfg.stderr) process.stderr.write(cfg.stderr);
if (cfg.write) for (const [f, text] of Object.entries(cfg.write)) writeFileSync(f, text);
if (cfg.image) {
  mkdirSync(path.dirname(cfg.image.to), { recursive: true });
  copyFileSync(cfg.image.from, cfg.image.to);
}
if (cfg.delayMs) await new Promise((r) => setTimeout(r, cfg.delayMs));
if (cfg.replay) process.stdout.write(readFileSync(cfg.replay, "utf8"));
if (cfg.hang) setInterval(() => {}, 1000);
else process.exitCode = cfg.exit ?? 0;
