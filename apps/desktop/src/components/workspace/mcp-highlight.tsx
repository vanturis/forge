import type { ReactNode } from "react";
import { Copy, Server } from "lucide-react";
import type { AgentId } from "@forge/protocol";
import type { MenuItem } from "@/components/ui/dropdown";
import { copyText } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { t } from "@/i18n";

/** Colour of an MCP card: its own one for a normal call, yellow and red like the FORGE cards. */
export type McpTone = "mcp" | "warning" | "danger";

export const MCP_ICON_TONE: Record<McpTone, string> = { mcp: "text-mcp", warning: "text-warning", danger: "text-danger" };

const MCP_BOX_TONE: Record<McpTone, string> = {
  mcp: "border-mcp/40 bg-mcp-soft",
  warning: "border-warning/40 bg-warning-soft",
  danger: "border-danger/40 bg-danger-soft",
};

/** The box of a call to one of the user's MCP servers; same shape as ForgeHighlight, so its gutter offset applies too. */
export function McpHighlight({ tone, children }: { tone: McpTone; children: ReactNode }) {
  return (
    <div data-mcp-highlight={tone} className={cn("group/mcp w-fit max-w-full rounded-lg border px-3 py-1.5", MCP_BOX_TONE[tone])}>
      {children}
    </div>
  );
}

export function McpLabel() {
  return <span className="shrink-0 text-2xs font-medium tracking-wide text-mcp opacity-70 transition-opacity group-hover/mcp:opacity-100">MCP</span>;
}

/** Right click on an MCP call. `name`: the full tool name, as permission rules want it. */
export function mcpMenu(name: string, agent: AgentId): MenuItem[] {
  return [
    { label: t.chat.tool.mcpServers, icon: <Server className="h-3.5 w-3.5" />, onSelect: () => useUi.getState().openExtensions("mcp", undefined, agent) },
    { label: t.chat.tool.mcpCopyName, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(name) },
  ];
}
