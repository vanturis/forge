import { describe, expect, it } from "vitest";
import { findModel, modelLabel, prettyModel, modelChoices } from "./models";

const models = [
  { value: "default", displayName: "Default (recommended)" },
  { value: "opus", displayName: "Opus 5.5" },
  { value: "claude-haiku-4-5-20251001", displayName: "Haiku 4.5" },
];

describe("model names", () => {
  it("finds the entry behind the full name and lists older models last under a heading", () => {
    const list = [
      { value: "default", resolvedModel: "claude-opus-5-6", displayName: "Default (recommended)", description: "" },
      { value: "claude-opus-5-5", resolvedModel: "claude-opus-5-5", displayName: "Opus 5.5", description: "", older: true },
      { value: "opus", resolvedModel: "claude-opus-5-6", displayName: "Opus 5.6", description: "" },
    ];
    expect(findModel("claude-opus-5-6[1m]", list)?.value).toBe("opus");
    expect(modelLabel("claude-opus-5-6[1m]", list)).toBe("Opus 5.6");
    expect(findModel(null, list)?.value).toBe("default");
    expect(modelChoices(list).map((m) => [m.value, m.section])).toEqual([
      ["opus", undefined],
      ["claude-opus-5-5", "Ältere Modelle"],
    ]);
  });

  it("uses Claude Code's display names for aliases", () => {
    expect(modelLabel("opus", models)).toBe("Opus 5.5");
    expect(modelLabel("claude-sonnet-5-5", models)).toBe("Sonnet 5.5");
    expect(prettyModel("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
    expect(prettyModel("gpt-6-luna")).toBe("GPT-6-Luna");
    expect(prettyModel("gemini-helium")).toBe("Gemini Helium");
  });

  it("finds the model entry for aliases, resolved IDs and the default", () => {
    expect(findModel("claude-opus-5-5", models)?.value).toBe("opus");
    expect(findModel(null, models)?.value).toBe("default");
    expect(findModel("claude-unknown-9", models)).toBeUndefined();
  });
});
