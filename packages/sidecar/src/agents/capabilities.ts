import { AGENT_FEATURES, type AgentFeatures, type Capability, type ProviderId } from "@forge/protocol";
import { tr } from "../i18n/index.js";

const ACP = "Agent Client Protocol";
const APP_SERVER = "codex app-server";

type Row = [key: "sessionStart" | "sessionSend" | "streamTokens" | "streamTools" | "approvals" | "resume" | "sessionsList" | "modelSwitch" | "permissionModes" | "policyHook" | "attachments" | "rewind" | "fork" | "questions" | "context" | "usage", state: Capability["state"], note: string];

type Way = Exclude<Row[0], "permissionModes" | "policyHook" | "attachments" | "rewind" | "questions"> | "slashCommands" | "background" | "fastMode";

/** By which way of its program each provider does something; what it cannot do stands in AGENT_FEATURES. */
const WAYS: Record<ProviderId, Partial<Record<Way, string>>> = {
  codex: {
    sessionStart: `${APP_SERVER}, thread/start`,
    sessionSend: "turn/steer",
    streamTokens: "item/agentMessage/delta",
    streamTools: "item/started, item/completed",
    approvals: "requestApproval",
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
    resume: "session/resume",
    sessionsList: "session/list",
    modelSwitch: "session/set_config_option",
    context: "usage_update, /compact",
    usage: "session/prompt, usage",
    slashCommands: "available_commands_update",
  },
};

/** What FORGE can do in sessions the provider leads, and by which way of its program; for the diagnostics. */
export function agentCapabilities(id: ProviderId): Capability[] {
  const labels = tr().core.claude.capabilities;
  const m = tr().core.providers.capabilities;
  const f = AGENT_FEATURES[id];
  const way = (w: Way) => WAYS[id][w] ?? "";
  const has = (feature: keyof AgentFeatures, w: Way, without: string, state: Capability["state"] = "unavailable") => ({ state: f[feature] ? ("supported" as const) : state, note: f[feature] ? way(w) : without });
  const send = has("messagesWhileWorking", "sessionSend", m.waitsForTurn, "partial");
  const fork = has("forkAtMessage", "fork", m.forkReplay, "partial");
  const rows: Row[] = [
    ["sessionStart", "supported", way("sessionStart")],
    ["sessionSend", send.state, send.note],
    ["streamTokens", "supported", way("streamTokens")],
    ["streamTools", "supported", way("streamTools")],
    ["approvals", "supported", way("approvals")],
    ["resume", "supported", way("resume")],
    ["sessionsList", "supported", way("sessionsList")],
    ["modelSwitch", "supported", way("modelSwitch")],
    ["permissionModes", "supported", m.modes],
    ["policyHook", "supported", m.policy],
    ["attachments", "supported", m.attachments],
    ["rewind", "partial", m.rewind],
    ["fork", fork.state, fork.note],
    ["questions", "supported", "ask_user, present_plan"],
    ["context", "supported", way("context")],
    ["usage", "supported", way("usage")],
  ];
  return [
    ...rows.map(([key, state, note]): Capability => ({ key, label: labels[key].label, state, note })),
    { key: "slashCommands", label: labels.slashCommands, state: "supported", note: way("slashCommands") },
    { key: "forgeTools", label: m.forgeTools, state: "supported", note: m.forgeToolsNote },
    { key: "background", label: m.background, ...has("backgroundCommands", "background", m.noBackground) },
    { key: "fastMode", label: "Fast Mode", ...has("fastMode", "fastMode", m.noFast) },
    { key: "remote", label: labels.remote.label, state: f.remote.by === "link" ? "supported" : "partial", note: f.remote.by === "link" ? m.remoteAgy : m.remoteCodex },
  ];
}
