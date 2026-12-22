import { describe, expect, it } from "vitest";
import { joinArgs, splitArgs } from "./mcp-args";

describe("arguments of an MCP server", () => {
  it.each([
    [["-y", "@upstash/context7-mcp"]],
    [["--db", "C:/Users/Max Muster/db.sqlite"]],
    [["C:\\Users\\Max Muster\\", "x"]],
    [['{"a": 1}', "it's"]],
    [[`beide "Arten" und '`, ""]],
    [[]],
  ])("come back unchanged from the line: %j", (args) => {
    expect(splitArgs(joinArgs(args))).toEqual(args);
  });

  it("reads what someone types", () => {
    expect(splitArgs('  -y  --name="My App" it\'s ')).toEqual(["-y", "--name=My App", "it's"]);
    expect(joinArgs(["-y", "pkg"])).toBe("-y pkg");
  });
});
