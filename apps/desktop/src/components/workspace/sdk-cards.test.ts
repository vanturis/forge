import { describe, expect, it } from "vitest";
import { parseWorkflow } from "./WorkflowCard";
import { parseSkillProposals } from "./SkillProposalsCard";
import { sideQuestionText } from "./SideQuestion";
import { fastModeHeld } from "./FastModeButton";
import { toolSummary } from "./chat-items";

// The answer of the Workflow tool as Claude Code 2.1.337 writes it (paths shortened).
const LAUNCHED = [
  "Workflow launched in background. Task ID: wifqholce",
  "Summary: Probe",
  "Transcript dir: C:\\Users\\u\\.claude\\projects\\p\\s\\subagents\\workflows\\wf_6f5340d2-5e6",
  "Script file: C:\\Users\\u\\.claude\\projects\\p\\s\\workflows\\scripts\\probe-run-wf_6f5340d2-5e6.js",
  '(Edit this file with Write/Edit and re-invoke Workflow with {scriptPath: "..."} to iterate without resending the script.)',
  "Run ID: wf_6f5340d2-5e6",
].join("\n");

const SCRIPT = `export const meta = {
  name: 'review-changes',
  description: "Review changed files, verify each finding",
  phases: [{ title: 'Review' }, { title: "Verify", detail: 'adversarial' }],
}
phase('Review')
const r = await agent('x', { label: 'name: nope' })`;

describe("Workflow card", () => {
  it("reads name, description and phases from the script and the ids from the answer", () => {
    const w = parseWorkflow({ script: SCRIPT }, LAUNCHED);
    expect(w.name).toBe("review-changes");
    expect(w.description).toBe("Review changed files, verify each finding");
    expect(w.phases).toEqual(["Review", "Verify"]);
    expect(w.taskId).toBe("wifqholce");
    expect(w.runId).toBe("wf_6f5340d2-5e6");
    expect(w.scriptPath).toMatch(/probe-run-wf_6f5340d2-5e6\.js$/);
    expect(w.remote).toBe(false);
  });

  it("names a saved workflow or a rerun of a stored script", () => {
    expect(parseWorkflow({ name: "nightly" }, null)).toMatchObject({ name: "nightly", saved: "nightly", phases: [] });
    const rerun = parseWorkflow({ scriptPath: "C:/x/workflows/scripts/probe-run-wf_6f5340d2-5e6.js", resumeFromRunId: "wf_1" }, null);
    expect(rerun).toMatchObject({ name: "probe-run", resumes: "wf_1" });
  });

  it("shows the workflow's name in the activity line", () => {
    expect(toolSummary("Workflow", { script: SCRIPT })).toBe("review-changes");
    expect(toolSummary("Workflow", { name: "nightly" })).toBe("nightly");
  });
});

describe("Skill proposals card", () => {
  it("keeps new skills and improvements and drops entries without a name", () => {
    const list = parseSkillProposals({
      proposals: [
        { name: "release-notes", kind: "new", description: "Write release notes", skillMd: "# Release notes", evidence: ["memory/a.md"] },
        { name: "deploy", kind: "improvement", target: "deploy", description: "Deploy", edits: [{ old_string: "a", new_string: "b" }] },
        { kind: "new", description: "no name" },
      ],
    });
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ kind: "new", skillMd: "# Release notes", evidence: ["memory/a.md"], edits: 0 });
    expect(list[1]).toMatchObject({ kind: "improvement", target: "deploy", skillMd: null, edits: 1 });
  });
});

describe("side question in the composer", () => {
  it("takes /btw with its question and nothing else", () => {
    expect(sideQuestionText("/btw was macht die Funktion?")).toBe("was macht die Funktion?");
    expect(sideQuestionText("/BTW  zwei\nZeilen ")).toBe("zwei\nZeilen");
    expect(sideQuestionText("/btw")).toBe("");
    expect(sideQuestionText("/btwx frage")).toBeNull();
    expect(sideQuestionText("bitte /btw")).toBeNull();
  });
});

describe("Fast Mode state", () => {
  it("says why a requested Fast Mode does not run", () => {
    expect(fastModeHeld({ fastMode: true, fast: { state: "on", reason: null } })).toBeNull();
    expect(fastModeHeld({ fastMode: undefined, fast: { state: "off", reason: "extra_usage_disabled" } })).toBeNull();
    expect(fastModeHeld({ fastMode: true, fast: { state: "off", reason: "extra_usage_disabled" } })).toMatch(/Nutzungsguthaben|usage credits/);
    expect(fastModeHeld({ fastMode: true, fast: { state: "off", reason: "something_new" } })).toBeTruthy();
    expect(fastModeHeld({ fastMode: true, fast: null })).toBeNull();
  });
});
