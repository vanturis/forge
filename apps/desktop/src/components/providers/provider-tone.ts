import type { AgentId } from "@forge/protocol";

/** Each provider in the color of its mark, so its work and its name stand out from those of whoever leads and from projects. */
export const PROVIDER_TONE: Record<AgentId, { border: string; head: string; mark: string; text: string }> = {
  antigravity: { border: "border-antigravity/40", head: "bg-antigravity/10", mark: "bg-antigravity/20", text: "text-antigravity" },
  claude: { border: "border-claude/40", head: "bg-claude/10", mark: "bg-claude/20", text: "text-claude" },
  codex: { border: "border-codex/40", head: "bg-codex/10", mark: "bg-codex/20", text: "text-codex" },
};
