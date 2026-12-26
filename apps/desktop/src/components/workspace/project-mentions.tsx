import { Fragment, useMemo, type ReactNode } from "react";
import { AtSign, Copy, FolderOpen, FolderSearch } from "lucide-react";
import { findImageMarks, findProjectMentions, findProviderMentions, mentionable, AGENT_NAMES, AGENT_VENDORS, type ProjectMention, type ProjectWithStatus, type AgentId, type ProviderMention, type ProviderMessageRef, type TextSpan } from "@forge/protocol";
import { ProviderLogo } from "@/components/providers/ProviderLogo";
import { PROVIDER_TONE } from "@/components/providers/provider-tone";
import { useProjects } from "@/lib/queries";
import { contextItems, copyText } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { Kbd } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { revealPath } from "./file-links";
import { providerMark } from "./provider-mentions";
import { withUltrathink } from "./ultrathink";
import { SentImageMark } from "./image-marks";
import { t } from "@/i18n";

const NONE: ProjectWithStatus[] = [];

/** The other projects a chat of `projectId` can refer to with "@Name", last opened first. */
export function useMentionTargets(projectId: string | null): { list: ProjectWithStatus[]; loading: boolean } {
  const projects = useProjects();
  const list = useMemo(() => {
    const all = projects.data;
    if (!all) return NONE;
    const current = all.find((p) => p.id === projectId) ?? null;
    return mentionable(all, current).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""));
  }, [projects.data, projectId]);
  return { list, loading: projects.isLoading };
}

/** The text in parts: `mention` renders each "@Name", the rest keeps the ultrathink colors. */
export function withMentions<M extends { start: number; end: number }>(text: string, mentions: readonly M[], mention: (label: string, m: M) => ReactNode): ReactNode {
  if (!mentions.length) return withUltrathink(text);
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of mentions) {
    if (m.start > at) out.push(<Fragment key={`t${at}`}>{withUltrathink(text.slice(at, m.start))}</Fragment>);
    out.push(<Fragment key={`m${m.start}`}>{mention(text.slice(m.start, m.end), m)}</Fragment>);
    at = m.end;
  }
  if (at < text.length) out.push(<Fragment key={`t${at}`}>{withUltrathink(text.slice(at))}</Fragment>);
  return out;
}

/**
 * For the copy behind the composer's field: only color, nothing that changes the width of a letter,
 * or the copy would no longer line up with what is typed.
 */
export function composerMention(label: string): ReactNode {
  return <span className="rounded-sm bg-accent-soft text-accent">{label}</span>;
}

/** Projects and providers in one list, in the order of the text; where both fit, the project named with "@" wins. */
export function mergeMentions(projects: readonly ProjectMention[], providers: readonly ProviderMention[]): Array<ProjectMention | ProviderMention> {
  const free = providers.filter((m) => !projects.some((p) => m.start < p.end && p.start < m.end));
  return [...projects, ...free].sort((a, b) => a.start - b.start);
}

interface MentionedTextProps {
  text: string;
  projectId: string | null;
  providers?: ProviderMessageRef[] | null;
  plain?: TextSpan[];
  /** images that came with the message; their marks ("[Bild #1]") are colored */
  images?: number;
  /** the image pointed at, in the text or below it */
  hot?: number | null;
  onHot?: (image: number | null) => void;
}

/** A sent message with its project mentions as links to the project, the providers it names in their color and the marks of its images. */
export function MentionedText({ text, projectId, providers, plain, images = 0, hot, onHot }: MentionedTextProps) {
  const { list } = useMentionTargets(projectId);
  const mentions = useMemo(() => {
    const catalog = (providers ?? []).map((p) => ({ id: p.provider, models: p.model ? [{ value: p.model, label: p.label ?? p.model }] : [] }));
    const named = mergeMentions(findProjectMentions(text, list), findProviderMentions(text, catalog, plain));
    return [...named, ...findImageMarks(text, images)].sort((a, b) => a.start - b.start);
  }, [text, list, providers, plain, images]);
  const parts = withMentions(text, mentions, (label, m) => {
    if ("image" in m) return <SentImageMark label={label} mark={m} hot={hot} onHot={onHot} />;
    if ("provider" in m) return providerMark(label, m);
    const p = list.find((x) => x.id === m.projectId);
    if (!p) return label;
    return (
      <button
        type="button"
        title={t.chat.mention.title(p.name, p.path)}
        onClick={() => useUi.getState().openProject(p.id)}
        onContextMenu={contextItems(() => [
          { label: t.chat.mention.open, icon: <FolderOpen className="h-3.5 w-3.5" />, onSelect: () => useUi.getState().openProject(p.id) },
          { label: t.projects.card.showInExplorer, icon: <FolderSearch className="h-3.5 w-3.5" />, onSelect: () => void revealPath(p.path) },
          { label: t.projects.card.copyPath, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(p.path) },
        ])}
        className="rounded-sm bg-accent-soft px-1 text-accent transition-colors hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
      >
        {label}
      </button>
    );
  });
  return <>{parts}</>;
}

const SKELETON_ROWS = 3;

/** Providers and projects above the composer while an "@…" is typed; the providers come first in the count of `index`. */
export function ProjectMentionMenu({
  providers,
  matches,
  loading,
  index,
  onProvider,
  onPick,
}: {
  providers: AgentId[];
  matches: ProjectWithStatus[];
  loading: boolean;
  index: number;
  onProvider: (id: AgentId) => void;
  onPick: (project: ProjectWithStatus) => void;
}) {
  if (!providers.length && !matches.length && !loading) return null;
  return (
    <div className="absolute bottom-full left-6 right-6 z-20 mb-1 animate-rise-in overflow-hidden rounded-lg border border-border bg-surface-2 shadow-xl">
      <div className="flex items-center justify-between gap-3 line-b px-3 py-1.5 text-caption text-subtle">
        <span className="flex min-w-0 items-center gap-1.5">
          <AtSign className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t.chat.mention.hint}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <Kbd>Tab</Kbd> {t.chat.mention.accept}
          <span aria-hidden>·</span>
          <Kbd>Esc</Kbd> {t.chat.mention.hide}
        </span>
      </div>
      {providers.map((id, i) => (
        <button
          key={id}
          type="button"
          role="option"
          aria-selected={i === index}
          onMouseDown={(e) => {
            e.preventDefault();
            onProvider(id);
          }}
          className={cn("flex w-full items-center gap-3 px-3 py-1.5 text-left", i === index ? "bg-surface-3" : "hover:bg-surface-3")}
        >
          <span className={cn("flex shrink-0 items-center gap-1.5 text-small font-semibold", PROVIDER_TONE[id].text)}>
            <ProviderLogo id={id} /> @{AGENT_NAMES[id]}
          </span>
          <span className="min-w-0 truncate text-small text-muted">{t.providers.mention.menuHint(AGENT_VENDORS[id])}</span>
        </button>
      ))}
      {loading ? (
        <SkeletonRegion label={t.chat.mention.loading}>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <div key={i} className="box-content flex h-[1.5em] items-center gap-3 px-3 py-1.5 text-small">
              <Skeleton className="h-3 w-24 shrink-0 rounded-sm bg-surface-3" />
              <Skeleton className="h-2.5 rounded-sm bg-surface-3" style={{ width: `${45 - i * 10}%` }} />
            </div>
          ))}
        </SkeletonRegion>
      ) : (
        <div role="listbox" aria-label={t.chat.mention.label}>
          {matches.map((p, i) => (
            <button
              key={p.id}
              role="option"
              aria-selected={i + providers.length === index}
              onMouseDown={(e) => {
                e.preventDefault();
                onPick(p);
              }}
              className={cn("flex w-full items-baseline gap-3 px-3 py-1.5 text-left", i + providers.length === index ? "bg-surface-3" : "hover:bg-surface-3")}
            >
              <span className="shrink-0 text-small font-semibold text-accent">@{p.name}</span>
              {p.group && <span className="shrink-0 text-caption text-subtle">{p.group}</span>}
              <span className="min-w-0 truncate text-small text-muted">{p.path}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
