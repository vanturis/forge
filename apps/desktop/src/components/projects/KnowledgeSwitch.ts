import type { QueryClient } from "@tanstack/react-query";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { t } from "@/i18n";

const m = t.projects.knowledge;

/** Switches the project knowledge of one project; its entries stay in the repository either way. */
export async function switchProjectKnowledge(qc: QueryClient, p: { id: string; name: string }, enabled: boolean) {
  try {
    await call("projects.update", { projectId: p.id, knowledgeEnabled: enabled });
    await qc.invalidateQueries({ queryKey: keys.project(p.id) });
    void qc.invalidateQueries({ queryKey: keys.projects });
    toast.success(enabled ? m.turnedOn : m.turnedOff, p.name);
  } catch (e) {
    toast.error(m.notSaved, errorMessage(e));
  }
}
