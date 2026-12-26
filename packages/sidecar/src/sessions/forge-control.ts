import type { SessionTool } from "../claude/runtime.js";
import { PHONE_TOOLS, runPhoneTool, type ParamSpec, type PhoneToolset } from "../phone/tools.js";
import { z } from "zod";
import { tr } from "../i18n/index.js";
import type { ConfirmRequest } from "./project-admin.js";

/** The functions of the phone for one session; `ask` shows the user a card. */
export type ControlToolset = (o: { sessionId: string; ask(what: string): Promise<boolean> }) => PhoneToolset;

export interface ControlDeps {
  toolset: ControlToolset;
  confirm(sessionId: string, req: ConfirmRequest): Promise<boolean>;
}

/**
 * Parts of the phone a session does not get: answering approvals (it would approve itself), what only makes sense
 * in a call, and what it has better tools for.
 */
const LEFT_OUT = new Set(["respond", "hang_up", "call_back", "remember", "knowledge"]);

const areas = () => PHONE_TOOLS.filter((t) => !LEFT_OUT.has(t.name));
export const CONTROL_AREAS = areas().map((t) => t.name) as [string, ...string[]];

/** Areas that only tell something. */
const READ_AREAS = new Set(["status", "details", "projects", "ask", "search", "usage", "files"]);
/** Actions that only tell something, by area. */
const READ_ACTIONS: Record<string, readonly string[]> = {
  background_task: ["output", "steps"],
  remote_control: ["status"],
  always_on_top: ["status"],
  chat_window: ["status"],
  dev_server: ["status", "output", "setup"],
  test_database: ["status", "log"],
  git: ["status", "log", "show", "branches", "diff", "unpushed", "account"],
  pull_request: ["status"],
  finish_agent: ["review"],
  project: ["info"],
  claude_md: ["list", "read"],
  sessions: ["list", "archive_list", "templates", "day_report", "ui_compare"],
  extensions: ["list", "read"],
  forge_system: ["diagnostics", "changelog", "install_check", "dev_status", "claude_check", "programs_check", "backup_list", "sync_status", "sync_versions", "support"],
  providers: ["status", "usage", "jobs", "images"],
};
/** Areas without actions: they tell the current state as long as nothing but these is given. */
const READ_WITHOUT_CHANGE: Record<string, readonly string[]> = {
  forge_settings: [],
  call_settings: [],
  dev_settings: ["project", "session"],
  project_automation: ["project", "session", "tag"],
};

export function onlyReads(area: string, args: Record<string, unknown>): boolean {
  if (READ_AREAS.has(area)) return true;
  const actions = READ_ACTIONS[area];
  if (actions) return typeof args.action === "string" && actions.includes(args.action);
  const harmless = READ_WITHOUT_CHANGE[area];
  return !!harmless && Object.keys(args).every((k) => harmless.includes(k));
}

/** Tags that hold a project back; taking one away gives sessions more room. */
const HOLDING_TAGS = new Set(["no-network", "project-files-only", "sandbox-only", "review-required"]);

/**
 * What loosens the rules a session works under, reaches FORGE from outside, or ends the session with FORGE
 * itself. The user is asked in every profile: a text the AI has read must not be able to do it.
 */
export function needsUser(area: string, a: Record<string, unknown>): boolean {
  switch (area) {
    case "session_settings":
      return a.permission_mode !== undefined;
    case "project":
      return a.profile !== undefined;
    case "project_automation":
      return a.on === false && HOLDING_TAGS.has(String(a.tag));
    case "forge_settings":
      return a.default_profile !== undefined || a.policy_rule !== undefined;
    case "call_settings":
      return a.number_action !== undefined;
    case "remote_control":
      return a.action !== "status" && a.action !== "off";
    case "git":
      return a.allow_protected === true;
    case "forge_system":
      return ["update_install", "update_install_now", "backup_restore", "sync_restore"].includes(String(a.action));
    default:
      return false;
  }
}

function paramLines(params: Record<string, ParamSpec>, indent = "  "): string[] {
  return Object.entries(params).flatMap(([name, p]) => {
    const values = p.type === "string" && p.enum ? `: ${p.enum.join(" | ")}` : "";
    const line = `${indent}${name} (${p.type}${p.optional ? "?" : ""})${values}${p.description ? ` - ${p.description}` : ""}`;
    return p.type === "array" ? [line, ...paramLines(p.items, `${indent}  `)] : [line];
  });
}

/** Arguments arrive as JSON text: an open object is a schema not every program passes on to its model. */
function parseArgs(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string" || !raw.trim()) return {};
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    throw new Error(tr().core.forgeTools.controlBadJson);
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(tr().core.forgeTools.controlBadJson);
  return v as Record<string, unknown>;
}

/**
 * forge_info and forge_control: whoever leads a session reaches nearly everything the user can do in FORGE. Both sit
 * on the tools of the phone, which cover every function of FORGE (test/phone-coverage.test.ts), so a new
 * function arrives here by itself.
 */
export function controlTools(sessionId: string, d: ControlDeps): SessionTool[] {
  const m = tr().core.forgeTools;
  const confirm = (area: string, args: Record<string, unknown>, description: string) =>
    d.confirm(sessionId, { toolName: "mcp__forge__forge_control", title: m.controlConfirmTitle, description: description.replace(/<<<[^>]*>>>/g, ""), input: { area, ...args } });
  let current = { area: "", args: {} as Record<string, unknown> };
  const toolset = d.toolset({ sessionId, ask: (what) => confirm(current.area, current.args, what) });
  const run = async (area: string, args: Record<string, unknown>) => {
    current = { area, args };
    return runPhoneTool(area, args, toolset, { hangup: () => {} });
  };
  const describe = (area: string) => {
    const spec = areas().find((t) => t.name === area)!;
    return [m.controlHelp(area), spec.description, ...paramLines(spec.params)].join("\n");
  };
  const args = z.string().max(100_000).optional().describe(m.controlArgs);
  return [
    {
      name: "forge_info",
      description: m.infoDescription,
      shape: { area: z.enum(CONTROL_AREAS).describe(m.controlArea), args },
      autoAllow: true,
      run: async (a) => {
        const area = String(a.area);
        if (a.args === undefined) return describe(area);
        const given = parseArgs(a.args);
        return onlyReads(area, given) ? run(area, given) : m.infoOnlyReads;
      },
    },
    {
      name: "forge_control",
      description: m.controlDescription,
      shape: { area: z.enum(CONTROL_AREAS).describe(m.controlArea), args: z.string().max(100_000).describe(m.controlArgs) },
      autoAllow: false,
      run: async (a) => {
        const area = String(a.area);
        const given = parseArgs(a.args);
        if (needsUser(area, given) && !(await confirm(area, given, m.controlConfirmText(area, JSON.stringify(given))))) return m.controlDeclined;
        return run(area, given);
      },
    },
  ];
}
