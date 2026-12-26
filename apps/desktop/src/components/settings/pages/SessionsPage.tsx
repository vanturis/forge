import { ShieldAlert } from "lucide-react";
import type { ProfileId } from "@forge/protocol";
import { PROFILE_IDS, PROFILE_INFO, useAutoModeOffered } from "@/components/projects/ProfileBadge";
import { Select } from "@/components/ui/select";
import { longSessionOptions } from "@/components/workspace/handoff";
import { bashBackgroundOptions, idleCloseOptions } from "../idle-close";
import { Group, Row, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { t } from "@/i18n";

const sv = t.views.settings;

/** How sessions with Claude start and work. */
export function SessionsPage({ s, save }: PageProps) {
  const autoOffered = useAutoModeOffered();
  return (
    <>
      <Group title={sv.newSessionsTitle} description={sv.newSessionsDescription}>
        <Row label={sv.profileForNewProjects} description={PROFILE_INFO[s.defaultProfile].description}>
          <Select<ProfileId>
            value={s.defaultProfile}
            onChange={(v) => void save({ defaultProfile: v })}
            className="w-64"
            options={PROFILE_IDS.map((p) => {
              const off = p === "auto" && !autoOffered && s.defaultProfile !== p;
              return { value: p, label: PROFILE_INFO[p].label, description: off ? t.projects.profile.autoUnavailable : PROFILE_INFO[p].description, disabled: off };
            })}
          />
        </Row>
        {s.defaultProfile === "autonomous" && (
          <div className="flex items-start gap-3 bg-danger-soft/40 px-4 py-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <p className="text-small text-muted">
              {sv.autonomousWarning}
            </p>
          </div>
        )}
      </Group>
      <Group title={sv.behaviorTitle}>
        <SwitchRow
          label={sv.promptSuggestionsLabel}
          description={sv.promptSuggestionsDescription}
          checked={s.promptSuggestions}
          onChange={(v) => void save({ promptSuggestions: v })}
        />
        <SwitchRow
          label={sv.uiCompareLabel}
          description={sv.uiCompareDescription}
          checked={s.uiCompare}
          onChange={(v) => void save({ uiCompare: v })}
        />
        <SwitchRow label={sv.knowledgeCareLabel} description={sv.knowledgeCareDescription} checked={s.knowledgeCare} onChange={(v) => void save({ knowledgeCare: v })} />
      </Group>
      <Group title={sv.contextTitle} description={sv.contextDescription}>
        <SwitchRow
          label={sv.fullContextWindowLabel}
          description={sv.fullContextWindowDescription}
          checked={s.fullContextWindow}
          onChange={(v) => void save({ fullContextWindow: v })}
        />
        <SwitchRow
          label={sv.idleCompactionLabel}
          description={sv.idleCompactionDescription}
          checked={s.idleCompaction}
          onChange={(v) => void save({ idleCompaction: v })}
        />
        <Row label={sv.longSessionLabel} description={sv.longSessionDescription}>
          <Select
            value={String(s.longSessionTokens)}
            onChange={(v) => void save({ longSessionTokens: Number(v) })}
            className="w-64"
            options={longSessionOptions(s.longSessionTokens)}
            aria-label={sv.longSessionLabel}
          />
        </Row>
      </Group>
      <Group title={sv.backgroundTitle}>
        <SwitchRow
          label={sv.autoBackgroundTasksLabel}
          description={sv.autoBackgroundTasksDescription}
          checked={s.autoBackgroundTasks}
          onChange={(v) => void save({ autoBackgroundTasks: v })}
        />
        <Row label={sv.bashBackgroundLabel} description={sv.bashBackgroundDescription}>
          <Select
            value={String(s.bashBackgroundMinutes)}
            onChange={(v) => void save({ bashBackgroundMinutes: Number(v) })}
            className="w-64"
            options={bashBackgroundOptions(s.bashBackgroundMinutes)}
            aria-label={sv.bashBackgroundLabel}
          />
        </Row>
        <Row label={sv.idleCloseLabel} description={sv.idleCloseDescription}>
          <Select
            value={String(s.idleCloseMinutes)}
            onChange={(v) => void save({ idleCloseMinutes: Number(v) })}
            className="w-64"
            options={idleCloseOptions(s.idleCloseMinutes)}
            aria-label={sv.idleCloseLabel}
          />
        </Row>
      </Group>
    </>
  );
}
