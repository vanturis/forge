import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TemplatesSettings } from "@/components/templates/TemplatesSettings";
import { FormSkeleton } from "@/components/ui/skeleton";
import { call, keys, useSettings } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { setAlwaysOnTop } from "@/lib/window-options";
import { toast } from "@/stores/toast";
import { useUi, type SettingsSection } from "@/stores/ui";
import { BackupSettings } from "./BackupSettings";
import { DesignSettings } from "./DesignSettings";
import { Group } from "./layout";
import { MenuDialog, type MenuGroup } from "./MenuDialog";
import { MemoryEditor } from "./MemoryEditor";
import { AboutPage } from "./pages/AboutPage";
import { DiagnosticsPage } from "./pages/DiagnosticsPage";
import { GeneralPage } from "./pages/GeneralPage";
import { GitHubPage } from "./pages/GitHubPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { SessionsPage } from "./pages/SessionsPage";
import { UpdatesPage } from "./pages/UpdatesPage";
import { UsagePage } from "./pages/UsagePage";
import { PhoneSettings } from "./PhoneSettings";
import { PolicySettings } from "./PolicySettings";
import { ProviderSettings } from "./ProviderSettings";
import { SECTIONS, SETTINGS_GROUPS, type PageProps } from "./sections";
import { togglePatch, type ToggleKey } from "./settings-index";
import { SettingsSearchResults } from "./SettingsSearch";
import { t } from "@/i18n";

const sv = t.views.settings;

const GROUPS: ReadonlyArray<MenuGroup<SettingsSection>> = SETTINGS_GROUPS.map((g) => ({ label: sv.groups[g.id], sections: g.sections.map((id) => SECTIONS.find((x) => x.id === id)!) }));

export default function SettingsDialog() {
  const shown = useUi((s) => s.settingsOpen);
  const section = useUi((s) => s.settingsSection);
  const openSettings = useUi((s) => s.openSettings);
  const close = useUi((s) => s.closeSettings);
  const s = useSettings().data;
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const searching = !!query.trim();
  const current = SECTIONS.find((x) => x.id === section) ?? SECTIONS[0]!;

  const save: PageProps["save"] = async (patch) => {
    try {
      qc.setQueryData(keys.settings, await call("settings.update", patch));
      void qc.invalidateQueries({ queryKey: keys.diagnostics });
      toast.saved();
      return true;
    } catch (e) {
      toast.error(sv.saveFailed, errorMessage(e));
      return false;
    }
  };
  const open = (id: SettingsSection) => {
    setQuery("");
    openSettings(id);
  };
  const toggle = (key: ToggleKey, on: boolean) => (key === "alwaysOnTop" ? void setAlwaysOnTop(qc, on) : void save(togglePatch(key, on)));

  return (
    <MenuDialog
      open={shown}
      onClose={() => {
        setQuery("");
        close();
      }}
      title={sv.title}
      menuLabel={sv.sectionsLabel}
      groups={GROUPS}
      current={searching ? null : current.id}
      onSelect={open}
      search={{ query, onChange: setQuery, placeholder: sv.search.placeholder, clear: sv.search.clear }}
      heading={searching ? sv.search.results : current.label}
      hint={searching ? query.trim() : current.hint}
    >
      {!s ? (
        <FormSkeleton groups={2} label={sv.loading} />
      ) : searching ? (
        <SettingsSearchResults query={query} sections={SECTIONS} settings={s} onToggle={toggle} onOpen={open} />
      ) : (
        <Page id={current.id} s={s} save={save} />
      )}
    </MenuDialog>
  );
}

function Page({ id, s, save }: PageProps & { id: SettingsSection }) {
  switch (id) {
    case "general":
      return <GeneralPage s={s} save={save} />;
    case "design":
      return <DesignSettings s={s} save={save} />;
    case "notifications":
      return <NotificationsPage s={s} save={save} />;
    case "providers":
      return <ProviderSettings s={s} save={save} />;
    case "sessions":
      return <SessionsPage s={s} save={save} />;
    case "usage":
      return <UsagePage s={s} save={save} />;
    case "templates":
      return <TemplatesSettings />;
    case "rules":
      return (
        <Group title={sv.rulesTitle} description={sv.rulesDescription}>
          <div className="p-4">
            <MemoryEditor scopes={["global"]} />
          </div>
        </Group>
      );
    case "policy":
      return <PolicySettings s={s} save={save} />;
    case "backup":
      return (
        <Group title={sv.backupTitle} description={sv.backupDescription}>
          <div className="p-4">
            <BackupSettings />
          </div>
        </Group>
      );
    case "github":
      return <GitHubPage s={s} save={save} />;
    case "phone":
      return <PhoneSettings />;
    case "updates":
      return <UpdatesPage s={s} save={save} />;
    case "diagnostics":
      return <DiagnosticsPage />;
    case "about":
      return <AboutPage s={s} save={save} />;
  }
}
