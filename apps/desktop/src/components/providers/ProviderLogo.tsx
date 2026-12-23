import { type AgentId, type ProviderId } from "@forge/protocol";
import antigravity from "@/assets/providers/antigravity.svg";
import codex from "@/assets/providers/codex.svg";
import { IconTile } from "@/components/ui/misc";
import { ClaudeMark } from "@/components/workspace/ClaudeMark";
import { cn } from "@/lib/utils";

/**
 * The providers' own marks; they belong to Google and OpenAI. SVGs from @lobehub/icons-static-svg 1.107.0
 * (MIT), Codex without its white tile. Images, not inline SVG: their gradient ids would clash.
 */
const LOGOS: Record<ProviderId, string> = { antigravity, codex };

/** Claude Code too: it takes jobs when another provider leads. Without a title: the logo sits in controls that have one. */
export function ProviderLogo({ id, className }: { id: AgentId; className?: string }) {
  if (id === "claude") return <ClaudeMark className={cn("h-3.5 w-3.5 shrink-0", className)} />;
  return <img src={LOGOS[id]} alt="" data-provider={id} draggable={false} className={cn("h-3.5 w-3.5 shrink-0", className)} />;
}

const inTile = { sm: "h-4 w-4", md: "h-5 w-5" } as const;

/** The mark on its tile, like Claude's in the sidebar card. */
export function ProviderTile({ id, size = "sm", working = false }: { id: AgentId; size?: keyof typeof inTile; working?: boolean }) {
  return (
    <IconTile size={size}>
      <ProviderLogo id={id} className={cn(inTile[size], working && "animate-soft-pulse")} />
    </IconTile>
  );
}
