import { describe, expect, it } from "vitest";
import { methods } from "@forge/protocol";
import { CONTROL_TOOL_FOR, NOT_IN_CONTROL } from "../src/control/coverage.js";
import { CONTROL_TOOLS } from "../src/control/tools.js";

describe("every FORGE function in forge_info and forge_control", () => {
  const all = Object.keys(methods);
  const tools = new Set(CONTROL_TOOLS.map((t) => t.name));

  it("maps every RPC method to an area or names why it has none", () => {
    const missing = all.filter((m) => !(m in CONTROL_TOOL_FOR) && !(m in NOT_IN_CONTROL));
    expect(missing, "RPC-Methoden ohne Bereich: in control/tools.ts ergänzen und in control/coverage.ts eintragen, oder dort mit Grund ausnehmen").toEqual([]);
  });

  it("lists a method only once and only methods that exist", () => {
    expect(Object.keys(CONTROL_TOOL_FOR).filter((m) => m in NOT_IN_CONTROL)).toEqual([]);
    expect([...Object.keys(CONTROL_TOOL_FOR), ...Object.keys(NOT_IN_CONTROL)].filter((m) => !all.includes(m))).toEqual([]);
  });

  it("names only areas that exist", () => {
    expect(Object.entries(CONTROL_TOOL_FOR).filter(([, tool]) => !tool || !tools.has(tool))).toEqual([]);
  });

  it("gives a reason for every exception", () => {
    expect(Object.entries(NOT_IN_CONTROL).filter(([, why]) => !why || why.trim().length < 15)).toEqual([]);
  });
});
