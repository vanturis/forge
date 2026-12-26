import { useEffect, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CheckCircle2, CircleDashed, CloudDownload, Copy, ExternalLink, GitPullRequest, RefreshCw, Sparkles, UploadCloud, Wrench, XCircle } from "lucide-react";
import type { GitIntegrated, GitSummary, Project, Session } from "@forge/protocol";
import { call, keys, useGitHubAccount, useGitStatus } from "@/lib/queries";
import { useUi } from "@/stores/ui";
import { errorMessage } from "@/lib/rpc";
import { openExternal } from "@/lib/native";
import { contextItems, copyText } from "@/lib/context-menu";
import { toast } from "@/stores/toast";
import { useActivity } from "@/stores/activity";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import type { MenuItem } from "@/components/ui/dropdown";
import { Checkbox } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { GitHubOwnerSelect } from "@/components/github/GitHubOwnerSelect";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

function useRefreshGit(projectId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.git(projectId) });
    void qc.invalidateQueries({ queryKey: ["pr", projectId] });
    void qc.invalidateQueries({ queryKey: keys.log(projectId) });
  };
}

/** "3 neue Commits vom Remote übernommen, 2 eigene darauf gesetzt" for the toast after push or pull. */
export function integratedText(i: GitIntegrated | null): string | undefined {
  if (!i) return undefined;
  const remote = t.git.sync.remoteCommits(i.remoteCommits);
  if (i.mode === "fast-forward") return t.git.sync.fastForward(remote);
  if (i.mode === "merge") return t.git.sync.mergedRemote(remote, i.localCommits);
  return t.git.sync.rebased(remote, i.localCommits);
}

type SyncResult = { integrated: GitIntegrated | null; session: Session | null };

/**
 * Runs a fetch, pull or push as project activity, refreshes the Git views and reports the outcome.
 * Conflicts with origin open the Claude session that resolves them. False when it failed.
 */
export async function runGitSync(qc: QueryClient, projectId: string, label: string, fn: () => Promise<SyncResult | unknown>, success: string): Promise<boolean> {
  try {
    const r = (await useActivity.getState().track(projectId, label, fn)) as Partial<SyncResult> | undefined;
    void qc.invalidateQueries({ queryKey: keys.git(projectId) });
    void qc.invalidateQueries({ queryKey: ["pr", projectId] });
    void qc.invalidateQueries({ queryKey: keys.log(projectId) });
    if (r?.session) {
      // Conflicts with origin: Claude resolves them in a new session and asks when it is unclear.
      qc.setQueryData(keys.session(r.session.id), r.session);
      void qc.invalidateQueries({ queryKey: keys.sessions(projectId) });
      useUi.getState().openProject(projectId, r.session.id);
      toast.info(t.git.sync.conflicts, t.git.sync.conflictsHint);
    } else {
      toast.success(success, integratedText(r?.integrated ?? null));
    }
    return true;
  } catch (e) {
    toast.error(t.git.sync.failed(label), errorMessage(e));
    return false;
  }
}

/** Hands the failed checks of the branch's pull request to a new session, which reads their logs and repairs the cause. */
export async function runFixChecks(qc: QueryClient, projectId: string): Promise<void> {
  try {
    const { session } = await useActivity.getState().track(projectId, t.git.sync.readingChecks, () => call("github.fixChecks", { projectId }));
    qc.setQueryData(keys.session(session.id), session);
    void qc.invalidateQueries({ queryKey: keys.sessions(projectId) });
    useUi.getState().openProject(projectId, session.id);
    toast.info(t.git.sync.fixStarted, t.git.sync.fixStartedHint);
  } catch (e) {
    toast.error(t.git.sync.fixNotStarted, errorMessage(e));
  }
}

/** Fetch, pull, push and publish of a project, one at a time, for the head of the Git tab: its button and its menu share it. */
export function useSync(project: Project) {
  const status = useGitStatus(project.id, project.exists);
  const account = useGitHubAccount();
  const refresh = useRefreshGit(project.id);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<"fetch" | "pull" | "push" | null>(null);
  const [publishing, setPublishing] = useState(false);

  // One at a time: a pull or push rebases, a second git command meanwhile fails on the lock or races it.
  const run = async (what: "fetch" | "pull" | "push", fn: () => Promise<SyncResult | unknown>, success: string) => {
    if (busy) return;
    setBusy(what);
    try {
      await runGitSync(qc, project.id, t.git.sync[what], fn, success);
    } finally {
      setBusy(null);
    }
  };
  return {
    summary: status.data?.summary,
    loading: status.isLoading,
    signedIn: !!account.data,
    busy,
    fetch: () => void run("fetch", () => call("git.fetch", { projectId: project.id }), t.git.sync.fetched),
    pull: () => void run("pull", () => call("git.pull", { projectId: project.id }), t.git.sync.pulled),
    // A click on push is the consent, also for main; only automatic pushes stay off protected branches.
    push: () => void run("push", () => call("git.push", { projectId: project.id, allowProtected: true }), t.git.sync.pushed),
    publish: () => setPublishing(true),
    dialog: <PublishDialog open={publishing} onOpenChange={setPublishing} project={project} onDone={refresh} />,
  };
}
export type Sync = ReturnType<typeof useSync>;

/** What to do with origin next: a push takes over new commits by itself, so it goes before a pull. */
function nextStep(s: GitSummary): "publish" | "push" | "pull" | "fetch" {
  if (!s.remoteUrl) return "publish";
  if (s.ahead > 0 || (s.branch && !s.upstream)) return "push";
  return s.behind > 0 ? "pull" : "fetch";
}

/** Where the branch stands compared with origin, in words. */
export function syncState(s: GitSummary): { text: string; tone: string } {
  const m = t.git.sync;
  if (!s.branch) return { text: "", tone: "" };
  if (!s.remoteUrl) return { text: m.onlyLocal, tone: "text-subtle" };
  if (!s.upstream) return { text: m.notOnOrigin, tone: "text-muted" };
  if (!s.ahead && !s.behind) return { text: m.upToDate, tone: "text-subtle" };
  return { text: [s.ahead > 0 && m.toPush(s.ahead), s.behind > 0 && m.toPull(s.behind)].filter(Boolean).join(", "), tone: s.behind > 0 ? "text-warning" : "text-muted" };
}

/** One button for the next step with origin; the other ones are in the menu beside it. `quiet`: something else comes first (open changes). */
export function SyncButton({ sync, quiet }: { sync: Sync; quiet: boolean }) {
  const { summary: s, busy } = sync;
  const m = t.git.sync;
  if (!s)
    return sync.loading ? (
      <SkeletonRegion label={m.loadingSync}>
        <Skeleton className="h-8 w-24" />
      </SkeletonRegion>
    ) : null;
  // What runs keeps its button until it is through, also when the numbers change meanwhile.
  const step = busy ?? nextStep(s);
  const Icon = { publish: UploadCloud, push: ArrowUp, pull: ArrowDown, fetch: CloudDownload }[step];
  const count = step === "push" ? s.ahead : step === "pull" ? s.behind : 0;
  const title = {
    publish: sync.signedIn ? m.publishOnGitHub : m.signInFirst,
    push: m.pushTitle(s.ahead),
    pull: m.pullTitle(s.behind),
    fetch: m.fetchTitle(s.upstream ?? null),
  }[step];
  return (
    <Button variant={quiet || step === "fetch" ? "outline" : "primary"} onClick={sync[step]} loading={busy !== null} disabled={step === "publish" && !sync.signedIn} title={title}>
      <Icon className="h-3.5 w-3.5" />
      {step === "publish" ? t.git.common.publish : m[step]}
      {count > 0 && <span className="tabular-nums">{count}</span>}
    </Button>
  );
}

export function syncItems(sync: Sync): MenuItem[] {
  const { summary: s } = sync;
  if (!s?.remoteUrl) return [];
  const m = t.git.sync;
  const disabled = sync.busy !== null;
  const icon = "h-3.5 w-3.5";
  return [
    { label: m.fetch, icon: <CloudDownload className={icon} />, onSelect: sync.fetch, disabled },
    { label: m.pull, icon: <ArrowDown className={icon} />, hint: s.behind ? String(s.behind) : undefined, onSelect: sync.pull, disabled },
    { label: m.push, icon: <ArrowUp className={icon} />, hint: s.ahead ? String(s.ahead) : undefined, onSelect: sync.push, disabled },
  ];
}

/** The pull request of the current branch, for GitHub remotes with an account signed in. */
export function usePullRequest(project: Project) {
  const status = useGitStatus(project.id, project.exists);
  const account = useGitHubAccount();
  const refresh = useRefreshGit(project.id);
  const qc = useQueryClient();
  const [fixing, setFixing] = useState(false);
  const summary = status.data?.summary;
  const offered = !!summary?.remoteUrl?.includes("github.com") && !!summary.branch && !!account.data;
  const pr = useQuery({
    queryKey: ["pr", project.id, summary?.branch],
    queryFn: () => call("github.pr", { projectId: project.id }),
    enabled: offered,
    staleTime: 30_000,
  });
  const [creating, setCreating] = useState(false);
  return {
    offered,
    pr,
    onMain: summary?.branch === "main" || summary?.branch === "master",
    create: () => setCreating(true),
    fixing,
    fix: () => {
      if (fixing) return;
      setFixing(true);
      void runFixChecks(qc, project.id).finally(() => setFixing(false));
    },
    dialog: <CreatePrDialog open={creating} onOpenChange={setCreating} project={project} onDone={refresh} />,
  };
}
export type PullRequest = ReturnType<typeof usePullRequest>;

/** The branch's pull request as one chip: number, state and checks; a click opens it on GitHub. Failed checks bring a button that has them repaired. Without a pull request a feature branch offers to create it. */
export function PullRequestChip({ request: { offered, pr, onMain, create, fix, fixing } }: { request: PullRequest }) {
  const m = t.git.sync;
  if (!offered) return null;
  if (pr.isLoading)
    return onMain ? null : (
      <SkeletonRegion label={m.loadingPr}>
        <Skeleton className="h-7 w-24" />
      </SkeletonRegion>
    );
  if (pr.isError)
    return (
      <Button size="sm" variant="ghost" onClick={() => void pr.refetch()} loading={pr.isFetching} title={`${m.prNotQueried}\n${errorMessage(pr.error)}`}>
        <RefreshCw className="h-3.5 w-3.5 text-danger" /> {m.retry}
      </Button>
    );
  const p = pr.data;
  if (!p)
    return onMain ? null : (
      <Button size="sm" variant="ghost" onClick={create}>
        <GitPullRequest className="h-3.5 w-3.5" /> {m.createPr}
      </Button>
    );
  const state = p.draft ? m.draft : p.state === "OPEN" ? m.open : p.state === "MERGED" ? m.merged : m.closed;
  const review = p.reviewDecision === "APPROVED" ? m.approved : p.reviewDecision === "CHANGES_REQUESTED" ? m.changesRequested : null;
  const broken = p.state === "OPEN" && p.checks.failed > 0;
  const chip = (
    <button
      onClick={() => void openExternal(p.url)}
      onContextMenu={contextItems(() => [
        { label: m.openOnGitHub, icon: <ExternalLink className="h-3.5 w-3.5" />, onSelect: () => void openExternal(p.url) },
        { label: m.copyPrLink, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(p.url) },
        { label: m.retry, icon: <RefreshCw className="h-3.5 w-3.5" />, onSelect: () => void pr.refetch() },
        ...(broken ? [{ label: m.fixChecks, icon: <Wrench className="h-3.5 w-3.5" />, onSelect: fix, disabled: fixing }] : []),
      ])}
      title={[`#${p.number} ${p.title}`, review, m.openOnGitHub].filter(Boolean).join("\n")}
      className="flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2 text-small text-muted transition-colors duration-120 hover:bg-surface-3 hover:text-fg"
    >
      <GitPullRequest className={cn("h-3.5 w-3.5", p.draft || p.state === "CLOSED" ? "text-subtle" : p.state === "MERGED" ? "text-accent" : "text-success")} />
      #{p.number} {review && p.state === "OPEN" ? review : state}
      {p.checks.total > 0 &&
        (p.checks.failed > 0 ? (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-danger" aria-label={m.checksFailed(p.checks.failed)} />
        ) : p.checks.pending > 0 ? (
          <CircleDashed className="h-3.5 w-3.5 shrink-0 text-warning" aria-label={m.checksRunning} />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-label={m.checksPassed} />
        ))}
    </button>
  );
  if (!broken) return chip;
  return (
    <>
      {chip}
      <Button size="sm" variant="outline" onClick={fix} loading={fixing} title={m.fixTitle(p.checks.failed)}>
        <Wrench className="h-3.5 w-3.5 text-danger" /> {m.fix}
      </Button>
    </>
  );
}

function PublishDialog({ open, onOpenChange, project, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; project: Project; onDone: () => void }) {
  const [name, setName] = useState(project.name.replace(/\s+/g, "-"));
  const [isPrivate, setPrivate] = useState(true);
  /** "" is the personal account */
  const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.git.sync.publishOnGitHub}
      description={t.git.sync.publishDescription}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.git.common.cancel}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!name.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await call("github.publish", { projectId: project.id, private: isPrivate, name, owner: owner || undefined });
                toast.success(t.git.sync.published, r.url);
                onDone();
                onOpenChange(false);
              } catch (e) {
                toast.error(t.git.sync.notPublished, errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.git.common.publish}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t.git.sync.createIn}>
          <GitHubOwnerSelect value={owner} onChange={setOwner} />
        </Field>
        <Field label={t.git.sync.repoName}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-body">
          <Checkbox checked={isPrivate} onChange={setPrivate} label={t.git.sync.private} /> {t.git.sync.private}
        </label>
      </div>
    </Dialog>
  );
}

export function CreatePrDialog({ open, onOpenChange, project, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; project: Project; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [base, setBase] = useState("main");
  const [draft, setDraft] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [busy, setBusy] = useState(false);

  const suggest = async () => {
    setSuggesting(true);
    try {
      const s = await call("github.suggestPr", { projectId: project.id });
      setTitle(s.title);
      setBody(s.body);
      setBase(s.base);
    } catch (e) {
      toast.error(t.git.sync.noSuggestion, errorMessage(e));
    } finally {
      setSuggesting(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    // Every opening starts fresh: the branch may have changed since the last PR.
    setTitle("");
    setBody("");
    setBase("main");
    setDraft(false);
    void suggest();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- suggest once when the dialog opens
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.git.sync.createPrTitle}
      className="w-170"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.git.common.cancel}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!title.trim() || suggesting}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await call("github.createPr", { projectId: project.id, title, body, base, draft });
                toast.success(t.git.sync.prCreated, r.url);
                void openExternal(r.url);
                onDone();
                onOpenChange(false);
              } catch (e) {
                toast.error(t.git.sync.prNotCreated, errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.git.common.create}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field label={t.git.sync.title}>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} disabled={suggesting} />
            </Field>
          </div>
          <Button variant="ghost" onClick={() => void suggest()} loading={suggesting} title={t.git.sync.suggestHint}>
            {!suggesting && <Sparkles className="h-3.5 w-3.5 text-accent" />} {t.git.sync.suggestion}
          </Button>
        </div>
        <Field label={t.git.sync.description}>
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} className="font-mono text-small" disabled={suggesting} />
        </Field>
        <div className="flex items-center gap-4">
          <div className="w-48">
            <Field label={t.git.sync.baseBranch}>
              <Input value={base} onChange={(e) => setBase(e.target.value)} className="font-mono text-small" />
            </Field>
          </div>
          <label className="mt-5 flex items-center gap-2 text-body">
            <Checkbox checked={draft} onChange={setDraft} label={t.git.sync.asDraft} /> {t.git.sync.asDraft}
          </label>
        </div>
        <p className="text-small text-subtle">{t.git.sync.pushedFirst}</p>
      </div>
    </Dialog>
  );
}
