import { PROVIDER_NAMES, type ProviderId, type ProviderRun } from "@forge/protocol";
import { t } from "@/i18n";

export type ProviderCardState = "asked" | "denied" | "running" | "done" | "failed" | "stopped";
const tr = t.providers.run;

/** "Codex arbeitet im Projekt", in two parts: the name and what it does. */
export function providerTitle(provider: ProviderId | null, kind: ProviderRun["kind"], state: ProviderCardState): { name: string; does: string } {
  const does = state === "stopped" ? tr.wasStopped : state === "denied" ? tr.wasDenied : tr.titles[kind][state];
  return { name: provider ? PROVIDER_NAMES[provider] : tr.other, does };
}
