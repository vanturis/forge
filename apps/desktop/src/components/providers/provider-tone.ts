import type { ProviderId } from "@forge/protocol";

/** Each provider in the color of its mark, so its work and its name stand out from Claude's and from projects. */
export const PROVIDER_TONE: Record<ProviderId, { border: string; head: string; mark: string; text: string }> = {
  antigravity: { border: "border-antigravity/40", head: "bg-antigravity/10", mark: "bg-antigravity/20", text: "text-antigravity" },
  codex: { border: "border-codex/40", head: "bg-codex/10", mark: "bg-codex/20", text: "text-codex" },
};
