import type { EffortLevel, ModelInfo } from "@forge/protocol";
import { useRuntimeInfo } from "@/lib/queries";
import { t } from "@/i18n";

/** "claude-opus-5-5" → "Opus 5.5"; used when Claude Code does not list the model. */
export function prettyModel(m: string): string {
  const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  // The way Codex and Antigravity write their own: "GPT-6-Luna", "Gemini Helium".
  if (m.startsWith("gpt-")) return ["GPT", ...m.split("-").slice(1).map(title)].join("-");
  if (m.startsWith("gemini-")) return m.split("-").map(title).join(" ");
  const core = m.replace(/^claude-/, "").replace(/-\d{8}$/, "").replace(/-(\d+)-(\d+)$/, " $1.$2").replace(/-(\d+)$/, " $1");
  return core.charAt(0).toUpperCase() + core.slice(1);
}

/** Display name of a model value or alias ("opus" → "Opus 5.5") from Claude Code's own model list. */
export function modelLabel(value: string, models: Array<{ value: string; displayName: string }> = []): string {
  const hit = findModel(value, models.filter((m) => m.value !== "default"));
  if (hit?.displayName) return hit.displayName;
  return prettyModel(value);
}

export function useModelLabel(): (value: string) => string {
  const models = useRuntimeInfo().data?.models ?? [];
  return (value) => modelLabel(value, models);
}

export const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const satisfies readonly EffortLevel[];

/** Model entry for a value, alias or the full name a running session reports ("claude-opus-5-6[1m]" is the entry "opus"). */
export function findModel<M extends { value: string; displayName: string; resolvedModel?: string }>(value: string | null, models: M[]): M | undefined {
  const v = value ?? "default";
  const full = v.replace(/\[1m\]$/i, "");
  return (
    models.find((m) => m.value === v) ??
    models.find((m) => m.value !== "default" && m.resolvedModel?.replace(/\[1m\]$/i, "") === full) ??
    models.find((m) => m.displayName === prettyModel(full))
  );
}

export interface ModelOption {
  value: string;
  label: string;
  description?: string;
  /** heading of the superseded models, which come last */
  section?: string;
}

/** Claude Code's models to choose from: the current ones first, then the older ones under a heading. */
export function modelChoices(models: ModelInfo[]): ModelOption[] {
  const listed = models.filter((m) => m.value !== "default");
  const option = (m: ModelInfo): ModelOption => ({ value: m.value, label: m.displayName || m.value, description: m.description, ...(m.older ? { section: t.ui.olderModels } : {}) });
  return [...listed.filter((m) => !m.older), ...listed.filter((m) => m.older)].map(option);
}
