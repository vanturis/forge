import { ChevronDown, ExternalLink, FlaskConical, RotateCw, Square } from "lucide-react";
import type { Project } from "@forge/protocol";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { BAR_CHIP } from "@/components/ui/bar";
import { useDevActions } from "@/components/workspace/DevServer";
import { useDevServer, useDevServices } from "@/lib/queries";
import { openExternal } from "@/lib/native";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { t } from "@/i18n";

const m = t.devtools.chip;
const ICON = "h-3.5 w-3.5";

/** ":5173" of an address; "" for one without a port. */
export const portOf = (url: string | null | undefined): string => /^https?:\/\/[^/]*(:\d+)/.exec(url ?? "")?.[1] ?? "";

/**
 * In the bar of a project from every area: its dev server runs (green, with the port), is starting (amber) or
 * crashed (red), and how many further processes run. Nothing of it: no chip. Its menu does what one wants then.
 */
export function DevServerChip({ project }: { project: Project }) {
  const dev = useDevServer(project.id).data;
  const services = (useDevServices(project.id).data ?? []).filter((s) => s.status === "running").length;
  const { start, stop } = useDevActions(project.id);
  const openDevTools = useUi((s) => s.openDevTools);
  const running = dev?.status === "running";
  const crashed = dev?.status === "failed" || (dev?.status === "exited" && dev.exitCode !== 0 && dev.exitCode !== null);
  if (!running && !crashed && !services) return null;
  const label = running ? (dev.url ? m.running : m.starting) : crashed ? m.crashed : m.processes(services);
  const more = (running || crashed) && services > 0 ? m.more(services) : "";
  const items: MenuItem[] = [
    ...(running && dev.url ? [{ label: m.open, hint: portOf(dev.url), icon: <ExternalLink className={ICON} />, onSelect: () => void openExternal(dev.url!) }] : []),
    ...(running || crashed ? [{ label: m.restart, icon: <RotateCw className={ICON} />, onSelect: () => void stop().then(start) }] : []),
    ...(running ? [{ label: m.stop, icon: <Square className={ICON} />, onSelect: () => void stop() }] : []),
    { label: m.show, icon: <FlaskConical className={ICON} />, onSelect: () => openDevTools(running || crashed ? "server" : "services") },
  ];
  return (
    <DropdownMenu
      align="end"
      items={items}
      trigger={
        <button data-dev-chip className={cn(BAR_CHIP, "shrink-0 animate-fade-in px-2.5")} aria-label={[label, more].filter(Boolean).join(", ")} title={[label, dev?.url, more].filter(Boolean).join("\n")}>
          <span className={cn("h-2 w-2 shrink-0 rounded-full", crashed ? "bg-danger" : running && !dev.url ? "animate-soft-pulse bg-warning" : "bg-success")} />
          <span className="hidden @4xl:inline">{label}</span>
          {running && portOf(dev.url) && <span className="font-mono text-small text-muted">{portOf(dev.url)}</span>}
          {more && <span className="text-small tabular-nums text-subtle">+{services}</span>}
          <ChevronDown className="h-3.5 w-3.5 text-subtle" />
        </button>
      }
    />
  );
}
