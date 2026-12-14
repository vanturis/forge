import { Search } from "lucide-react";
import { useUi } from "@/stores/ui";
import { Kbd } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Looks like a search box, opens the command palette (Ctrl+K). In the middle of FORGE's own title bar
 * (`compact`, Windows); without one it sits in the sidebar above the navigation.
 */
export function SearchField({ compact = false }: { compact?: boolean }) {
  return (
    <button
      onClick={() => useUi.getState().setPaletteOpen(true)}
      className={cn(
        "flex w-full items-center whitespace-nowrap rounded-md border border-border bg-surface-2 text-subtle shadow-xs transition-colors duration-120 hover:border-border-strong hover:text-muted",
        compact ? "h-7 gap-2 pl-2.5 pr-1.5 text-small" : "h-9 gap-2.5 pl-3.5 pr-2.5 text-body",
      )}
      aria-label={t.layout.searchField.label}
    >
      <Search className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      <span className="flex-1 text-left">{t.layout.searchField.placeholder}</span>
      <Kbd>{t.layout.searchField.kbd}</Kbd>
    </button>
  );
}
