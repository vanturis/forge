import { ChevronRight, SearchX } from "lucide-react";
import type { Settings } from "@forge/protocol";
import type { SettingsSection } from "@/stores/ui";
import { EmptyState } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { SETTING_OPTIONS, SETTING_TOGGLES, type ToggleKey } from "./settings-index";
import type { SettingsSectionDef } from "./layout";
import { t } from "@/i18n";

const m = t.views.settings.search;

interface Hit {
  id: string;
  label: string;
  section: SettingsSectionDef<SettingsSection>;
  /** a switch that can be set right in the list */
  toggle?: ToggleKey;
}

/** Settings whose name, search words or section contain every word of the query; a match in the name comes first. */
export function findSettings(query: string, sections: ReadonlyArray<SettingsSectionDef<SettingsSection>>): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const by = new Map(sections.map((s) => [s.id, s]));
  const all: Array<Hit & { text: string }> = [
    ...sections.map((s) => ({ id: `section-${s.id}`, label: s.label, section: s, text: s.hint ?? "" })),
    ...Object.entries(SETTING_TOGGLES).map(([key, d]) => ({ id: `toggle-${key}`, label: d.label, section: by.get(d.section)!, toggle: key as ToggleKey, text: d.keywords ?? "" })),
    ...SETTING_OPTIONS.map((o) => ({ id: `option-${o.id}`, label: o.label, section: by.get(o.section)!, text: o.keywords ?? "" })),
  ];
  const inName = (h: Hit) => words.every((w) => h.label.toLowerCase().includes(w));
  return all
    .filter((h) => words.every((w) => `${h.label} ${h.section.label} ${h.text}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(inName(b)) - Number(inName(a)));
}

/** Results of the search on the settings page: switches work right here, everything else leads to its section. */
export function SettingsSearchResults({
  query,
  sections,
  settings,
  onToggle,
  onOpen,
}: {
  query: string;
  sections: ReadonlyArray<SettingsSectionDef<SettingsSection>>;
  settings: Settings;
  onToggle: (key: ToggleKey, on: boolean) => void;
  onOpen: (section: SettingsSection) => void;
}) {
  const hits = findSettings(query, sections);
  if (!hits.length)
    return (
      <EmptyState icon={<SearchX className="h-9 w-9" />} title={m.none(query.trim())}>
        {m.noneHint}
      </EmptyState>
    );
  return (
    <section className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-sm" aria-label={m.results}>
      {hits.map((h) => (
        <div key={h.id} className="flex items-center gap-4 pr-4">
          <button type="button" onClick={() => onOpen(h.section.id)} className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors duration-120 hover:bg-surface-2">
            <h.section.Icon className="h-4 w-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body">{h.label}</span>
              <span className="block truncate text-caption text-subtle">{h.section.label}</span>
            </span>
            {!h.toggle && <ChevronRight className="h-4 w-4 shrink-0 text-subtle transition-transform duration-120 group-hover:translate-x-0.5" />}
          </button>
          {h.toggle && <Switch checked={settings[h.toggle]} onChange={(on) => onToggle(h.toggle!, on)} label={h.label} />}
        </div>
      ))}
    </section>
  );
}
