import type { Capability, ProviderId } from "@forge/protocol";
import { tr } from "../i18n/index.js";

const ACP = "Agent Client Protocol";
const APP_SERVER = "codex app-server";

type Row = [key: "sessionStart" | "sessionSend" | "streamTokens" | "streamTools" | "approvals" | "resume" | "sessionsList" | "modelSwitch" | "permissionModes" | "policyHook" | "attachments" | "rewind" | "fork" | "questions" | "context" | "usage", state: Capability["state"], note: string];

/** What FORGE can do in sessions the provider leads, and by which way of its program; for the diagnostics. */
export function agentCapabilities(id: ProviderId): Capability[] {
  const labels = tr().core.claude.capabilities;
  const m = tr().core.providers.capabilities;
  const codex = id === "codex";
  const via = (codexWay: string, acpWay: string) => (codex ? codexWay : acpWay);
  const rows: Row[] = [
    ["sessionStart", "supported", via(`${APP_SERVER}, thread/start`, `${ACP}, session/new`)],
    ["sessionSend", codex ? "supported" : "partial", codex ? "turn/steer" : m.waitsForTurn],
    ["streamTokens", "supported", via("item/agentMessage/delta", "agent_message_chunk")],
    ["streamTools", "supported", via("item/started, item/completed", "tool_call, tool_call_update")],
    ["approvals", "supported", via("requestApproval", "session/request_permission")],
    ["resume", "supported", via("thread/resume", "session/resume")],
    ["sessionsList", "supported", via("thread/list", "session/list")],
    ["modelSwitch", "supported", via("turn/start", "session/set_config_option")],
    ["permissionModes", "supported", m.modes],
    ["policyHook", "supported", m.policy],
    ["attachments", "supported", m.attachments],
    ["rewind", "partial", m.rewind],
    ["fork", codex ? "supported" : "partial", codex ? "thread/fork" : m.forkReplay],
    ["questions", "supported", "ask_user, present_plan"],
    ["context", "supported", via("tokenUsage, thread/compact", "usage_update, /compact")],
    ["usage", "supported", via("thread/tokenUsage", "session/prompt, usage")],
  ];
  return [
    ...rows.map(([key, state, note]): Capability => ({ key, label: labels[key].label, state, note })),
    { key: "slashCommands", label: labels.slashCommands, state: "supported", note: via("skills/list, /review, /compact", "available_commands_update") },
    { key: "forgeTools", label: m.forgeTools, state: "supported", note: m.forgeToolsNote },
    { key: "background", label: m.background, state: codex ? "supported" : "unavailable", note: codex ? "thread/backgroundTerminals" : m.noBackground },
    { key: "fastMode", label: "Fast Mode", state: codex ? "supported" : "unavailable", note: codex ? "serviceTier" : m.noFast },
    { key: "remote", label: labels.remote.label, state: codex ? "partial" : "supported", note: codex ? m.remoteCodex : m.remoteAgy },
  ];
}
