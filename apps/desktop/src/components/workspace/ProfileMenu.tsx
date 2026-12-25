import { useQueryClient } from "@tanstack/react-query";
import type { ProfileId, Project } from "@forge/protocol";
import { PROFILE_IDS, PROFILE_INFO, ProfileIcon, useAutoModeOffered } from "@/components/projects/ProfileBadge";
import { DropdownMenu } from "@/components/ui/dropdown";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { t } from "@/i18n";

const m = t.workspace.header;

/** What the AI may do without asking, at the input where the work is given: the shield of the project's permission profile and its menu. */
export function ProfileMenu({ project }: { project: Project }) {
  const qc = useQueryClient();
  const sandboxOnly = project.tags.includes("sandbox-only");
  const autoOffered = useAutoModeOffered();
  const setProfile = async (profile: ProfileId) => {
    // Shown at once; the refetch afterwards brings the stored state, also after an error.
    qc.setQueryData(keys.project(project.id), (p: Project | undefined) => (p ? { ...p, profile } : p));
    try {
      await call("projects.update", { projectId: project.id, profile });
      await qc.invalidateQueries({ queryKey: keys.project(project.id) });
      void qc.invalidateQueries({ queryKey: keys.projects });
      toast.success(m.profileSet(PROFILE_INFO[profile].label), m.profileSetHint);
    } catch (e) {
      void qc.invalidateQueries({ queryKey: keys.project(project.id) });
      toast.error(m.profileNotChanged, errorMessage(e));
    }
  };
  return (
    <DropdownMenu
      align="start"
      header={m.profileHeader}
      trigger={
        <button
          type="button"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-120 hover:bg-surface-3 data-[state=open]:bg-surface-3 [&>svg]:h-4 [&>svg]:w-4"
          aria-label={m.profileAria(PROFILE_INFO[project.profile].label)}
          title={`${PROFILE_INFO[project.profile].label}: ${m.profileChange}`}
        >
          <ProfileIcon profile={project.profile} />
        </button>
      }
      items={PROFILE_IDS.map((p) => ({
        label: `${PROFILE_INFO[p].label}${p === project.profile ? m.active : ""}`,
        disabled: (p === "autonomous" && sandboxOnly) || (p === "auto" && !autoOffered && project.profile !== p),
        hint: p === "autonomous" && sandboxOnly ? "sandbox-only" : p === "auto" && !autoOffered && project.profile !== p ? t.projects.profile.autoUnavailableShort : undefined,
        icon: <ProfileIcon profile={p} />,
        onSelect: () => void setProfile(p),
      }))}
    />
  );
}
