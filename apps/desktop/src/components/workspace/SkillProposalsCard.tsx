import { Copy, Sparkles } from "lucide-react";
import { contextItems, copyText } from "@/lib/context-menu";
import { cardKey, useCardState } from "@/stores/card-state";
import { Badge } from "@/components/ui/misc";
import { Collapse } from "@/components/ui/collapse";
import { Markdown } from "./Markdown";
import { LinkedText } from "./file-links";
import { t } from "@/i18n";

export interface SkillProposal {
  name: string;
  kind: "new" | "improvement";
  target: string | null;
  description: string;
  evidence: string[];
  /** the whole SKILL.md of a new skill */
  skillMd: string | null;
  edits: number;
}

/** The proposals of the propose_skills tool (SDK 0.3.337 schema). Tolerates missing fields. */
export function parseSkillProposals(input: Record<string, unknown>): SkillProposal[] {
  const list = Array.isArray(input.proposals) ? (input.proposals as Array<Record<string, unknown>>) : [];
  return list.flatMap((p) =>
    p && typeof p.name === "string" && p.name.trim()
      ? [
          {
            name: p.name,
            kind: p.kind === "improvement" ? "improvement" : "new",
            target: typeof p.target === "string" && p.target.trim() ? p.target : null,
            description: typeof p.description === "string" ? p.description : "",
            evidence: Array.isArray(p.evidence) ? p.evidence.filter((e): e is string => typeof e === "string") : [],
            skillMd: typeof p.skillMd === "string" && p.skillMd.trim() ? p.skillMd : null,
            edits: Array.isArray(p.edits) ? p.edits.length : 0,
          } satisfies SkillProposal,
        ]
      : [],
  );
}

const asText = (p: SkillProposal) => `${p.name}${p.target ? ` (${p.target})` : ""}: ${p.description}${p.skillMd ? `\n\n${p.skillMd}` : ""}`;

/** Skills Claude Code proposes to write or improve, as a list instead of the raw tool input. */
export function SkillProposalsCard({ sessionId, itemKey, input }: { sessionId: string; itemKey: string; input: Record<string, unknown> }) {
  const m = t.chat.cards.skills;
  const proposals = parseSkillProposals(input);
  return (
    <div className="rounded-md border border-border bg-surface" role="group" aria-label={m.title(proposals.length)}>
      <div className="flex items-center gap-2 px-3 py-2 text-body">
        <Sparkles className="h-4 w-4 shrink-0 text-accent" />
        <span className="font-semibold">{m.title(proposals.length)}</span>
      </div>
      <div className="divide-y divide-border border-t border-border">
        {proposals.map((p, i) => (
          <Proposal key={i} sessionId={sessionId} itemKey={`${itemKey}:${i}`} proposal={p} />
        ))}
      </div>
    </div>
  );
}

function Proposal({ sessionId, itemKey, proposal: p }: { sessionId: string; itemKey: string; proposal: SkillProposal }) {
  const m = t.chat.cards.skills;
  const [open, setOpen] = useCardState(cardKey(sessionId, itemKey, "skill"), false);
  return (
    <div className="space-y-1 px-3 py-2.5" onContextMenu={contextItems(() => [{ label: m.copy, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void copyText(asText(p)) }])}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-all font-mono text-small text-fg">{p.name}</span>
        <Badge tone={p.kind === "new" ? "accent" : "neutral"}>{p.kind === "new" ? m.new : m.improvement}</Badge>
        {p.target && p.target !== p.name && <span className="text-small text-subtle">{m.target(p.target)}</span>}
        {p.edits > 0 && <span className="text-small text-subtle">{m.edits(p.edits)}</span>}
      </div>
      {p.description && <div className="text-body">{p.description}</div>}
      {p.evidence.length > 0 && (
        <div className="text-small text-muted">
          {m.evidence}: <LinkedText text={p.evidence.join(", ")} />
        </div>
      )}
      {p.skillMd && (
        <>
          <button type="button" className="text-small text-accent hover:underline" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? m.hideSkill : m.showSkill}
          </button>
          <Collapse open={open}>
            <div className="mt-1 max-h-96 overflow-y-auto rounded-md bg-surface-2 px-3 py-2 text-body">
              <Markdown text={p.skillMd} />
            </div>
          </Collapse>
        </>
      )}
    </div>
  );
}
