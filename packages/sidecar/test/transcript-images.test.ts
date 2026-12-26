import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { messageImagesOf, transcriptImagesOf } from "../src/sessions/transcript-images.js";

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
    expect(await transcriptImagesOf(claude, "s1", cwd, "t1", null)).toEqual([{ mediaType: "image/png", base64: "QUFB" }]);
    expect(await transcriptImagesOf(claude, "s1", cwd, "t2", null)).toBeNull();
    appendFileSync(main, result("t2", [img("QkJC"), img("Q0ND")]));
    expect((await transcriptImagesOf(claude, "s1", cwd, "t2", null))?.map((i) => i.base64)).toEqual(["QkJC", "Q0ND"]);
  });

  it("looks in the subagents' transcripts for a subagent's call", async () => {
    writeFileSync(path.join(dir, "s1", "subagents", "agent-a.jsonl"), result("t9", [img("WllZ")]));
    expect(await transcriptImagesOf(claude, "s1", cwd, "t9", "call_a")).toEqual([{ mediaType: "image/png", base64: "WllZ" }]);
  });

  it("finds the transcript when the session moved to another folder", async () => {
    expect(await transcriptImagesOf(claude, "s1", "D:\\elsewhere", "t1", null)).toHaveLength(1);
  });

  it("reads only the transcript of the subagent that made the call when its meta file names it", async () => {
    const sub = path.join(dir, "s1", "subagents");
    writeFileSync(path.join(sub, "agent-b.jsonl"), result("t10", [img("QkFE")]));
    writeFileSync(path.join(sub, "agent-c.jsonl"), result("t10", [img("R1VU")]));
    writeFileSync(path.join(sub, "agent-c.meta.json"), JSON.stringify({ toolUseId: "call_c" }));
    expect((await transcriptImagesOf(claude, "s1", cwd, "t10", "call_c"))?.[0]?.base64).toBe("R1VU");
    expect(await transcriptImagesOf(claude, "s1", cwd, "t11", "call_c")).toBeNull();
  });

  it("finds results across block borders and waits for a line that is still being written", async () => {
    const big = path.join(dir, "s2.jsonl");
    const data = "A".repeat(3 * 1024 * 1024);
    writeFileSync(big, Array.from({ length: 5 }, (_, i) => result(`b${i}`, [img(data + i)])).join("") + result("b9", [img("RU5E")]).trimEnd());
    const got = await Promise.all(["b3", "b0", "b4", "b1", "b2"].map((id) => transcriptImagesOf(claude, "s2", cwd, id, null)));
    expect(got.map((g) => g?.[0]?.base64.at(-1))).toEqual(["3", "0", "4", "1", "2"]);
    expect(await transcriptImagesOf(claude, "s2", cwd, "b9", null)).toBeNull();
    appendFileSync(big, "\n");
    expect((await transcriptImagesOf(claude, "s2", cwd, "b9", null))?.[0]?.base64).toBe("RU5E");
  });

  it("finds the images of a message the user sent", async () => {
    const line = { type: "user", parentUuid: "u0", uuid: "u1", message: { content: [img("SEFM"), { type: "text", text: "schau" }] } };
    writeFileSync(path.join(dir, "s3.jsonl"), JSON.stringify(line) + "\n" + JSON.stringify({ type: "assistant", parentUuid: "u1", uuid: "u2" }) + "\n");
    expect((await messageImagesOf(claude, "s3", cwd, "u1"))?.map((i) => i.base64)).toEqual(["SEFM"]);
    expect(await messageImagesOf(claude, "s3", cwd, "u7")).toBeNull();
  });
});
