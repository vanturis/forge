import { afterEach, describe, expect, it } from "vitest";
import { setLanguage, tr } from "../src/i18n/index.js";
import { excerptData } from "../src/control/session-info.js";
import { CONTROL_TOOLS, runControlTool, type ControlToolset } from "../src/control/tools.js";

describe("forge_info and forge_control in English", () => {
  afterEach(() => setLanguage("de"));

  it("describes the areas and answers in the language of the app", async () => {
    setLanguage("en");
    const status = CONTROL_TOOLS.find((t) => t.name === "status")!;
    expect(status.description).toMatch(/^Overview/);
    const details = CONTROL_TOOLS.find((t) => t.name === "details")!;
    expect(details.params.session!.description).toBe(tr().control.params.session);
    // The data markers stay the same in both languages.
    expect(excerptData("text", 10)).toContain("<<<SESSION-DATEN>>>");
    expect(excerptData("", 10)).toBe(tr().control.pending.noText);
    expect(await runControlTool("nope", {}, {} as ControlToolset)).toMatch(/^Error: /);
  });

  it("has every German text in English, the descriptions included", () => {
    setLanguage("en");
    for (const t of CONTROL_TOOLS) {
      expect(t.description, t.name).toBeTruthy();
      for (const [k, p] of Object.entries(t.params)) if (p.type !== "boolean" && p.type !== "number" && !(p.type === "string" && p.enum)) expect(p.description ?? "", `${t.name}.${k}`).not.toMatch(/[äöüß]/);
    }
  });
});
