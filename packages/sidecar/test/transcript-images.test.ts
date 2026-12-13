import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { transcriptImagesOf } from "../src/sessions/transcript-images.js";

const img = (data: string) => ({ type: "image", source: { type: "base64", media_type: "image/png", data } });
const result = (id: string, content: unknown) => JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content }] } }) + "\n";

describe("images of tool results from the transcript files", () => {
  const claude = mkdtempSync(path.join(os.tmpdir(), "forge-ti-"));
  const cwd = "C:\\code\\shop";
  const dir = path.join(claude, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  mkdirSync(path.join(dir, "s1", "subagents"), { recursive: true });
  const main = path.join(dir, "s1.jsonl");
  writeFileSync(main, result("t0", "text only") + result("t1", [img("QUFB")]));

  it("finds a result by its call, also one written after the first look", async () => {
    expect(await transcriptImagesOf(claude, "s1", cwd, "t1", false)).toEqual([{ mediaType: "image/png", base64: "QUFB" }]);
    expect(await transcriptImagesOf(claude, "s1", cwd, "t2", false)).toBeNull();
    appendFileSync(main, result("t2", [img("QkJC"), img("Q0ND")]));
    expect((await transcriptImagesOf(claude, "s1", cwd, "t2", false))?.map((i) => i.base64)).toEqual(["QkJC", "Q0ND"]);
  });

  it("looks in the subagents' transcripts for a subagent's call", async () => {
    writeFileSync(path.join(dir, "s1", "subagents", "agent-a.jsonl"), result("t9", [img("WllZ")]));
    expect(await transcriptImagesOf(claude, "s1", cwd, "t9", true)).toEqual([{ mediaType: "image/png", base64: "WllZ" }]);
  });

  it("finds the transcript when the session moved to another folder", async () => {
    expect(await transcriptImagesOf(claude, "s1", "D:\\elsewhere", "t1", false)).toHaveLength(1);
  });
});
