import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, ShieldBan, ShieldCheck, ShieldOff } from "lucide-react";
import { PolicyRuleId, type SessionEventBody } from "@forge/protocol";
import { isChatWindow } from "@/lib/chat-windows";
import { contextItems } from "@/lib/context-menu";
import { setPolicyRule } from "@/lib/policy-rules";
import { useSettings } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

type Blocked = Extract<SessionEventBody, { type: "policy.blocked" }>;

const ICON = "h-3.5 w-3.5";

/**
 * Switches the rule that blocked a call, right where the block shows, and back again. Only for rules of the
 * blocklist: what auto mode, the profile or a failed check refused has no switch.
 */
export function PolicySwitch({ blocked }: { blocked: Blocked }) {
  const p = t.chat.policy;
  const qc = useQueryClient();
  const settings = useSettings().data;
  const rule = blocked.by === "auto" ? undefined : PolicyRuleId.safeParse(blocked.rule).data;
  const change = useMutation({
    mutationFn: (blocks: boolean) => setPolicyRule(qc, rule!, blocks),
    onError: (e) => toast.error(p.notSwitched, errorMessage(e)),
  });
  if (!rule || !settings) return null;
  const off = settings.disabledPolicyRules.includes(rule);
  // A chat window has no settings of its own.
  const openList = isChatWindow() ? null : () => useUi.getState().openSettings("policy");
  const icon = off ? <ShieldCheck className={ICON} /> : <ShieldOff className={ICON} />;
  return (
    <div
      className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-subtle"
      onContextMenu={contextItems(() => [
        { label: off ? p.turnOn : p.turnOff, icon, onSelect: () => change.mutate(off) },
        ...(openList ? [{ label: p.openList, icon: <ShieldBan className={ICON} />, onSelect: openList }] : []),
      ])}
    >
      <Button size="sm" variant="outline" loading={change.isPending} onClick={() => change.mutate(off)}>
        {icon} {off ? p.turnOn : p.turnOff}
      </Button>
      {openList && (
        <Button size="sm" variant="ghost" onClick={openList}>
          {p.openList}
        </Button>
      )}
      <span role="status">{off ? p.isOff : p.scope}</span>
    </div>
  );
}

/** Under a tool call: why it did not run. */
export function PolicyNote({ blocked }: { blocked: Blocked }) {
  return (
    <>
      <div className="flex items-start gap-1.5 text-small text-danger">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 break-words">
          {blocked.by === "auto" ? (
            blocked.message
          ) : (
            <>
              {t.chat.tool.blockedByPolicy} {blocked.message} <span className="font-mono text-subtle">({blocked.rule})</span>
            </>
          )}
        </span>
      </div>
      <PolicySwitch blocked={blocked} />
    </>
  );
}
