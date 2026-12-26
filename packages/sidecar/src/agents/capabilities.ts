import { AGENT_FEATURES, providerOf, type AgentId, type Capability, type ProviderId } from "@forge/protocol";
import { tr } from "../i18n/index.js";

const ACP = "Agent Client Protocol";
const APP_SERVER = "codex app-server";

type Way =
  | "sessionStart" | "sessionSend" | "streamTokens" | "streamTools" | "approvals" | "interrupt" | "resume" | "sessionsList" | "modelSwitch"
  | "permissionModes" | "policyHook" | "attachments" | "rewind" | "fork" | "questions" | "context" | "usage" | "slashCommands" | "forgeTools" | "background" | "fastMode";

/** By which way of its program each provider does something; what it cannot do stands in AGENT_FEATURES. */
const WAYS: Record<ProviderId, Partial<Record<Way, string>>> = {
  codex: {
    sessionStart: `${APP_SERVER}, thread/start`,
    sessionSend: "turn/steer",
    streamTokens: "item/agentMessage/delta",
    streamTools: "item/started, item/completed",
    approvals: "requestApproval",
    interrupt: "turn/interrupt",
    resume: "thread/resume",
    sessionsList: "thread/list",
    modelSwitch: "turn/start",
    fork: "thread/fork",
    context: "tokenUsage, thread/compact",
    usage: "thread/tokenUsage",
    slashCommands: "skills/list, /review, /compact",
    background: "thread/backgroundTerminals",
    fastMode: "serviceTier",
  },
  antigravity: {
    sessionStart: `${ACP}, session/new`,
    sessionSend: "session/prompt",
    streamTokens: "agent_message_chunk",
    streamTools: "tool_call, tool_call_update",
    approvals: "session/request_permission",
    interrupt: "session/cancel",
    resume: "session/resume",
    sessionsList: "session/list",
    modelSwitch: "session/set_config_option",
    context: "usage_update, /compact",
    usage: "session/prompt, usage",
    slashCommands: "available_commands_update",
  },
};

/** What the last session of Claude Code reported about itself; commands null: none started yet. */
export interface ClaudeReport {
  commands: number | null;
  interruptReceipt: boolean;
}

type Entry = { state: Capability["state"]; note: string };
const yes = (note: string): Entry => ({ state: "supported", note });
const partly = (note: string): Entry => ({ state: "partial", note });
const no = (note: string): Entry => ({ state: "unavailable", note });

function claudeEntries(r: ClaudeReport): Record<Way, Entry> {
  const c = tr().core.claude.capabilities;
  const f = AGENT_FEATURES.claude;
  const m = tr().core.providers.capabilities;
  return {
    sessionStart: yes(c.sessionStart.note),
    sessionSend: yes(c.sessionSend.note),
    streamTokens: yes(c.streamTokens.note),
    streamTools: yes(c.streamTools.note),
    approvals: yes(c.approvals.note),
    interrupt: yes(r.interruptReceipt ? c.interruptReceipt : "interrupt()"),
    resume: yes(c.resume.note),
    sessionsList: yes(c.sessionsList.note),
    modelSwitch: yes(c.modelSwitch.note),
    permissionModes: yes(c.permissionModes.note),
    policyHook: yes(c.policyHook.note),
    attachments: yes(c.attachments.note),
    rewind: yes(c.rewind.note),
    fork: yes(c.fork.note),
    questions: yes(c.questions.note),
    context: yes(c.context.note),
    usage: yes(c.usage.note),
    slashCommands: partly(r.commands === null ? c.slashUnknown : c.slashReported(r.commands)),
    forgeTools: yes("createSdkMcpServer()"),
    background: f.backgroundCommands ? yes("stopTask(), get_task_output") : no(m.noBackground),
    fastMode: f.fastMode ? yes("settings.fastMode") : no(m.noFast),
  };
}

function providerEntries(id: ProviderId): Record<Way, Entry> {
  const m = tr().core.providers.capabilities;
  const f = AGENT_FEATURES[id];
  const way = (w: Way) => WAYS[id][w] ?? "";
  return {
    sessionStart: yes(way("sessionStart")),
    sessionSend: f.messagesWhileWorking ? yes(way("sessionSend")) : partly(m.waitsForTurn),
    streamTokens: yes(way("streamTokens")),
    streamTools: yes(way("streamTools")),
    approvals: yes(way("approvals")),
    interrupt: yes(way("interrupt")),
    resume: yes(way("resume")),
    sessionsList: yes(way("sessionsList")),
    modelSwitch: yes(way("modelSwitch")),
    permissionModes: yes(m.modes),
    policyHook: yes(m.policy),
    attachments: yes(m.attachments),
    rewind: partly(m.rewind),
    fork: f.forkAtMessage ? yes(way("fork")) : partly(m.forkReplay),
    questions: yes("ask_user, present_plan"),
    context: yes(way("context")),
    usage: yes(way("usage")),
    slashCommands: yes(way("slashCommands")),
    forgeTools: yes(m.forgeToolsNote),
    background: f.backgroundCommands ? yes(way("background")) : no(m.noBackground),
    fastMode: f.fastMode ? yes(way("fastMode")) : no(m.noFast),
  };
}

/** What FORGE can do in sessions the program leads, and by which way; the same list in the same order for each. */
export function agentCapabilities(id: AgentId, report: ClaudeReport = { commands: null, interruptReceipt: false }): Capability[] {
  const c = tr().core.claude.capabilities;
  const m = tr().core.providers.capabilities;
  const labels: Record<Way, string> = {
    sessionStart: c.sessionStart.label,
    sessionSend: c.sessionSend.label,
    streamTokens: c.streamTokens.label,
    streamTools: c.streamTools.label,
    approvals: c.approvals.label,
    interrupt: c.interrupt,
    resume: c.resume.label,
    sessionsList: c.sessionsList.label,
    modelSwitch: c.modelSwitch.label,
    permissionModes: c.permissionModes.label,
    policyHook: c.policyHook.label,
    attachments: c.attachments.label,
    rewind: c.rewind.label,
    fork: c.fork.label,
    questions: c.questions.label,
    context: c.context.label,
    usage: c.usage.label,
    slashCommands: c.slashCommands,
    forgeTools: m.forgeTools,
    background: m.background,
    fastMode: "Fast Mode",
  };
  const provider = providerOf(id);
  const entries = provider ? providerEntries(provider) : claudeEntries(report);
  const { remote } = AGENT_FEATURES[id];
  const remoteNote: Record<AgentId, string> = { claude: c.remote.note, codex: m.remoteCodex, antigravity: m.remoteAgy };
  return [
    ...(Object.keys(labels) as Way[]).map((key): Capability => ({ key, label: labels[key], ...entries[key] })),
    { key: "remote", label: `Remote Control (${remote.app})`, state: remote.by === "link" ? "supported" : "partial", note: remoteNote[id] },
  ];
}
