import type { QueryClient } from "@tanstack/react-query";
import type { PolicyRuleId } from "@forge/protocol";
import { call, keys } from "./queries";

let queue: Promise<unknown> = Promise.resolve();

/** Switches one rule of the blocklist. The list is saved whole, so changes wait for each other and start from what is stored. */
export function setPolicyRule(qc: QueryClient, rule: PolicyRuleId, blocks: boolean): Promise<void> {
  const change = queue.then(async () => {
    const { disabledPolicyRules } = await call("settings.get", {});
    const rest = disabledPolicyRules.filter((r) => r !== rule);
    qc.setQueryData(keys.settings, await call("settings.update", { disabledPolicyRules: blocks ? rest : [...rest, rule] }));
  });
  queue = change.catch(() => {});
  return change;
}
