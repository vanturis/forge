import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, ImagePlus, Paperclip, Save, Settings2, Sparkles, Square, Trash2, Wand2, X } from "lucide-react";
import { AGENT_NAMES, IMAGE_ASPECTS, MAX_IMAGE_PROMPT, MAX_IMAGE_REFERENCES, PROVIDER_NAMES, PROVIDER_VENDORS, type AgentId, type GeneratedImage, type ImageAspect, type ProviderId, type ProviderRun } from "@forge/protocol";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { copyImage } from "@/components/workspace/PreviewShot";
import { pastedName, uploadPasted } from "@/components/workspace/useAttachments";
import { imageUrl } from "@/lib/image-url";
import { call, keys, useProject, useProviders } from "@/lib/queries";
import { errorMessage, RpcCallError } from "@/lib/rpc";
import { useImageDialog } from "@/stores/image-dialog";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { ImageForge, PixelReveal } from "./ImageForge";
import { ProviderLogo, ProviderTile } from "./ProviderLogo";
import { imageName, imageReference, imageToChat, ProviderImage, useProviderImage } from "./provider-image";
import { t } from "@/i18n";

const ti = t.providers.image;
const LATEST = 8;

/** The dialog in the main window and in chat windows; opened through useImageDialog. */
export function ImageDialogHost() {
  const open = useImageDialog((s) => s.open);
  return open ? <ImageDialog /> : null;
}

function ImageDialog() {
  const { projectId, draftKey, prompt, aspect, references, runId, setPrompt, setAspect, setReferences, setRun, close } = useImageDialog();
  const qc = useQueryClient();
  const providers = useProviders();
  const project = useProject(projectId).data;
  const latest = useQuery({ queryKey: keys.providerImages, queryFn: () => call("images.list", { limit: LATEST }), staleTime: 10_000 });
  const run = useQuery({ queryKey: keys.providerRun(runId ?? ""), queryFn: async () => (await call("providers.runs", { limit: 50 })).find((r) => r.id === runId) ?? null, enabled: !!runId, staleTime: Infinity }).data;
  const [picked, setPicked] = useState<ProviderId | null>(null);
  const [starting, setStarting] = useState(false);
  /** one of the latest images, shown instead of the newest result */
  const [chosen, setChosen] = useState<GeneratedImage | null>(null);
  const files = useRef<HTMLInputElement>(null);
  /** the job that was seen at work here: its image comes out of the field, an older one is just there */
  const watched = useRef<string | null>(null);

  const offered = (providers.data ?? []).filter((p) => p.enabled && p.path && p.loggedIn !== false);
  const provider = [picked, offered[0]?.id].find((id) => id && offered.some((p) => p.id === id)) ?? null;
  const running = run?.status === "running";
  useEffect(() => {
    if (running) watched.current = runId;
  }, [running, runId]);
  const shown = chosen ?? (run?.status === "done" ? (run.images.at(-1) ?? null) : null);

  const add = async (list: File[]) => {
    const images = list.filter((f) => f.type.startsWith("image/"));
    const room = MAX_IMAGE_REFERENCES - references.length;
    if (images.length > room) toast.info(ti.maxReferences(MAX_IMAGE_REFERENCES));
    for (const f of images.slice(0, Math.max(0, room))) {
      try {
        const up = await uploadPasted(f, pastedName(f));
        if (up.preview) URL.revokeObjectURL(up.preview);
        if (up.attachment.kind === "path") {
          const { path } = up.attachment;
          setReferences((cur) => [...cur, { ref: { kind: "upload", path }, name: up.name }]);
        }
      } catch (e) {
        toast.error(t.chat.attachments.notAdded, errorMessage(e));
      }
    }
  };

  const generate = async () => {
    if (!provider || prompt.trim().length < 3 || starting || running) return;
    setStarting(true);
    try {
      const next = await call("images.generate", { prompt: prompt.trim(), provider, aspect, references: references.map((r) => r.ref), ...(projectId ? { projectId } : {}) });
      qc.setQueryData(keys.providerRun(next.id), (cur: ProviderRun | undefined) => cur ?? next);
      setChosen(null);
      setRun(next.id);
    } catch (e) {
      toast.error(ti.notStarted, errorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  if (providers.data && !offered.length)
    return (
      <Dialog
        open
        onOpenChange={(o) => !o && close()}
        title={ti.title}
        footer={
          <Button
            variant="primary"
            onClick={() => {
              close();
              useUi.getState().openSettings("providers");
            }}
          >
            <Settings2 className="h-3.5 w-3.5" /> {ti.openSettings}
          </Button>
        }
      >
        <p className="text-body text-muted">{ti.noProvider}</p>
      </Dialog>
    );

  const view = running || starting ? "making" : shown ? "result" : "compose";
  /** back to the description, which stays for the next try */
  const again = () => {
    setChosen(null);
    setRun(null);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title={ti.title} description={view === "compose" ? ti.description : undefined} className="w-180">
      <div key={view} className="flex animate-fade-in flex-col gap-4">
        {view === "making" ? (
          <Making run={running ? run : null} provider={run && running ? run.provider : provider!} prompt={running ? run.prompt : prompt.trim()} aspect={aspect} />
        ) : view === "result" ? (
          <Result
            key={shown!.id}
            image={shown!}
            fresh={!chosen && watched.current === runId}
            project={project ? { id: project.id, name: project.name } : null}
            draftKey={draftKey}
            onAgain={again}
            onEdit={() => {
              setReferences(() => [imageReference(shown!)]);
              setPrompt("");
              again();
            }}
          />
        ) : (
          <>
            {run?.status === "failed" ? <ErrorBanner title={ti.failed}>{run.error}</ErrorBanner> : run?.status === "stopped" ? <p className="text-body text-muted">{ti.stopped}</p> : null}
            <div className="rounded-lg border border-border bg-surface-2 transition-colors duration-120 focus-within:border-border-strong">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void generate();
                }}
                onPaste={(e) => {
                  const pasted = [...e.clipboardData.files];
                  if (!pasted.length) return;
                  e.preventDefault();
                  void add(pasted);
                }}
                // What was asked for last is selected: typing replaces it, a click changes it.
                onFocus={(e) => e.currentTarget.select()}
                aria-label={ti.prompt}
                placeholder={ti.promptPlaceholder}
                maxLength={MAX_IMAGE_PROMPT}
                rows={5}
                className="border-0 bg-transparent px-4 pt-3.5 text-ui shadow-none focus:border-0 focus:ring-0 focus-visible:ring-0"
                autoFocus
              />
              {references.length > 0 && (
                <div className="flex flex-wrap gap-1.5 px-3 pb-1" aria-label={ti.references}>
                  {references.map((r, i) => (
                    <span key={`${r.name}-${i}`} className="flex max-w-60 items-center gap-1 rounded-sm bg-surface-3 py-0.5 pl-2 pr-1 text-small">
                      <span className="truncate">{r.name}</span>
                      <button type="button" aria-label={ti.removeReference(r.name)} title={ti.removeReference(r.name)} className="rounded p-0.5 text-subtle hover:text-fg" onClick={() => setReferences((cur) => cur.filter((_, x) => x !== i))}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 p-2.5">
                {providers.data ? (
                  <Select<ProviderId>
                    value={provider ?? undefined}
                    onChange={setPicked}
                    options={offered.map((p) => ({ value: p.id, label: PROVIDER_NAMES[p.id], icon: <ProviderLogo id={p.id} />, description: PROVIDER_VENDORS[p.id] }))}
                    className="w-40"
                    aria-label={ti.provider}
                  />
                ) : (
                  <Skeleton className="h-8 w-40 rounded-md" />
                )}
                <Select<ImageAspect> value={aspect} onChange={setAspect} options={IMAGE_ASPECTS.map((a) => ({ value: a, label: ti.aspects[a] }))} className="w-40" aria-label={ti.aspect} />
                <Button variant="ghost" onClick={() => files.current?.click()} disabled={references.length >= MAX_IMAGE_REFERENCES} title={ti.referencesHint}>
                  <ImagePlus className="h-3.5 w-3.5" /> {ti.addReference}
                </Button>
                <input
                  ref={files}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  hidden
                  onChange={(e) => {
                    void add([...(e.target.files ?? [])]);
                    e.target.value = "";
                  }}
                />
                <Button variant="primary" className="ml-auto" onClick={() => void generate()} disabled={!provider || prompt.trim().length < 3}>
                  <Sparkles className="h-3.5 w-3.5" /> {ti.generate}
                </Button>
              </div>
            </div>
            {latest.isPending ? (
              <SkeletonRegion label={ti.loadingLatest} className="flex gap-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 w-20 rounded-md" />
                ))}
              </SkeletonRegion>
            ) : latest.data?.length ? (
              <section>
                <h3 className="mb-2 text-small text-muted">{ti.latest}</h3>
                <div className="flex flex-wrap gap-2">
                  {latest.data.map((i) => (
                    <ProviderImage key={i.id} image={i} className="h-20 max-w-36" draftKey={draftKey} projectId={projectId} onClick={() => setChosen(i)} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </Dialog>
  );
}

/** The same place for the field that glows and for the image that comes out of it: as large as format and window allow. */
const stage = (ratio: number) => ({ width: `min(100%, calc(min(27rem, 52vh) * ${ratio}))`, aspectRatio: String(ratio) });

function Making({ run, provider, prompt, aspect }: { run: ProviderRun | null; provider: AgentId; prompt: string; aspect: ImageAspect }) {
  const [stopping, setStopping] = useState(false);
  const [w, h] = aspect.split(":").map(Number);
  const ratio = w! / h!;
  return (
    <>
      <div role="status" aria-busy aria-label={ti.generating(AGENT_NAMES[provider])} className="mx-auto overflow-hidden rounded-lg border border-border bg-surface-2" style={stage(ratio)}>
        <ImageForge ratio={ratio} />
      </div>
      <p className="mx-auto line-clamp-2 max-w-140 text-center text-body text-muted" title={prompt}>
        {prompt}
      </p>
      <div className="flex items-center gap-3">
        <ProviderTile id={provider} size="md" />
        <div className="min-w-0 flex-1">
          <div className="text-body">
            {ti.generating(AGENT_NAMES[provider])} <Elapsed since={run?.startedAt} />
          </div>
          <div className="text-small text-muted">{run?.steps.at(-1)?.kind === "retry" ? t.providers.run.steps.retry : ti.generatingHint}</div>
        </div>
        <Button
          variant="outline"
          loading={stopping}
          disabled={!run}
          onClick={() => {
            setStopping(true);
            call("providers.stopRun", { runId: run!.id })
              .catch((e: unknown) => toast.error(t.providers.run.stopFailed, errorMessage(e)))
              .finally(() => setStopping(false));
          }}
        >
          <Square className="h-3 w-3 fill-current" /> {ti.stop}
        </Button>
      </div>
    </>
  );
}

/** Minutes and seconds since the job began. */
function Elapsed({ since }: { since: string | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const start = Date.parse(since ?? "");
  const s = Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 1000)) : 0;
  return <span className="ml-1 tabular-nums text-subtle">{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</span>;
}

function Result({ image, fresh, project, draftKey, onAgain, onEdit }: { image: GeneratedImage; /** just made: it comes out of the squares */ fresh: boolean; project: { id: string; name: string } | null; draftKey: string | null; onAgain: () => void; onEdit: () => void }) {
  const qc = useQueryClient();
  const data = useProviderImage(image.id).data;
  const [target, setTarget] = useState(`public/images/${imageName(image.prompt)}`);
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (overwrite: boolean) => {
    if (!project || !target.trim()) return;
    setBusy(true);
    try {
      const { path } = await call("images.save", { imageId: image.id, projectId: project.id, path: target.trim(), overwrite });
      setExists(false);
      toast.success(ti.saved, path);
    } catch (e) {
      if (e instanceof RpcCallError && e.code === "CONFLICT") setExists(true);
      else toast.error(ti.notSaved, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      const { mediaType, base64 } = await call("images.read", { imageId: image.id });
      await copyImage({ mediaType, base64 });
    } catch (e) {
      toast.error(t.chat.toolImages.notCopied, errorMessage(e));
    }
  };
  const remove = async () => {
    try {
      await call("images.delete", { imageId: image.id });
      onAgain();
      void qc.invalidateQueries({ queryKey: keys.providerImages });
    } catch (e) {
      toast.error(ti.deleteFailed, errorMessage(e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative mx-auto" style={stage(image.width / image.height)}>
        <ProviderImage image={image} className="h-full w-full" draftKey={draftKey} projectId={project?.id ?? null} />
        {fresh && data && <PixelReveal src={imageUrl(data)} />}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="ghost" onClick={onAgain}>
          <ArrowLeft className="h-3.5 w-3.5" /> {ti.again}
        </Button>
        {draftKey && (
          <Button size="sm" variant="outline" onClick={() => void imageToChat(image, draftKey)}>
            <Paperclip className="h-3.5 w-3.5" /> {ti.toChat}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={onEdit}>
          <Wand2 className="h-3.5 w-3.5" /> {ti.edit}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void copy()}>
          <Copy className="h-3.5 w-3.5" /> {ti.copy}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void remove()}>
          <Trash2 className="h-3.5 w-3.5" /> {ti.delete}
        </Button>
        <span className="ml-auto flex items-center gap-1.5 text-caption text-subtle">
          <ProviderLogo id={image.provider} /> {PROVIDER_NAMES[image.provider]}, {image.width} × {image.height}
        </span>
      </div>
      {project && (
        <div>
          <div className="flex gap-2">
            <Input
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                setExists(false);
              }}
              onKeyDown={(e) => e.key === "Enter" && void save(false)}
              aria-label={ti.saveTarget(project.name)}
              title={ti.saveTarget(project.name)}
              className="font-mono text-small"
            />
            <Button variant={exists ? "danger" : "primary"} loading={busy} disabled={!target.trim()} onClick={() => void save(exists)}>
              <Save className="h-3.5 w-3.5" /> {exists ? ti.replace : ti.save}
            </Button>
          </div>
          {exists && <p className="mt-1 text-small text-warning">{ti.exists}</p>}
        </div>
      )}
    </div>
  );
}
