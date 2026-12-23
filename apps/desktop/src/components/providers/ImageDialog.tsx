import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ImagePlus, Paperclip, Save, Settings2, Sparkles, Square, Trash2, Wand2, X } from "lucide-react";
import { IMAGE_ASPECTS, MAX_IMAGE_PROMPT, MAX_IMAGE_REFERENCES, PROVIDER_NAMES, PROVIDER_VENDORS, type GeneratedImage, type ImageAspect, type ProviderId, type ProviderRun } from "@forge/protocol";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { copyImage } from "@/components/workspace/PreviewShot";
import { pastedName, uploadPasted } from "@/components/workspace/useAttachments";
import { call, keys, useProject, useProviders, useSettings } from "@/lib/queries";
import { errorMessage, RpcCallError } from "@/lib/rpc";
import { useImageDialog } from "@/stores/image-dialog";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { ProviderLogo, ProviderTile } from "./ProviderLogo";
import { imageName, imageReference, imageToChat, ProviderImage } from "./provider-image";
import { t } from "@/i18n";

const ti = t.providers.image;
const LATEST = 8;

/** The dialog in the main window and in chat windows; opened through useImageDialog. */
export function ImageDialogHost() {
  const open = useImageDialog((s) => s.open);
  return open ? <ImageDialog /> : null;
}

function ImageDialog() {
  const { projectId, draftKey, references, runId, setReferences, setRun, close } = useImageDialog();
  const qc = useQueryClient();
  const settings = useSettings().data;
  const providers = useProviders();
  const project = useProject(projectId).data;
  const latest = useQuery({ queryKey: keys.providerImages, queryFn: () => call("images.list", { limit: LATEST }), staleTime: 10_000 });
  const run = useQuery({ queryKey: keys.providerRun(runId ?? ""), queryFn: async () => (await call("providers.runs", { limit: 50 })).find((r) => r.id === runId) ?? null, enabled: !!runId, staleTime: Infinity }).data;
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<ImageAspect>("1:1");
  const [picked, setPicked] = useState<ProviderId | null>(null);
  const [starting, setStarting] = useState(false);
  /** one of the latest images, shown instead of the newest result */
  const [chosen, setChosen] = useState<GeneratedImage | null>(null);
  const files = useRef<HTMLInputElement>(null);

  const offered = (providers.data ?? []).filter((p) => p.enabled && p.path && p.loggedIn !== false);
  const provider = [picked, settings?.imageProvider, offered[0]?.id].find((id) => id && offered.some((p) => p.id === id)) ?? null;
  const running = run?.status === "running";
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

  return (
    <Dialog open onOpenChange={(o) => !o && close()} title={ti.title} description={ti.description} className="w-180">
      <div className="flex flex-col gap-4">
        <Field label={ti.prompt}>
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
            placeholder={ti.promptPlaceholder}
            maxLength={MAX_IMAGE_PROMPT}
            rows={4}
            autoFocus
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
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
          <Select<ImageAspect> value={aspect} onChange={setAspect} options={IMAGE_ASPECTS.map((a) => ({ value: a, label: ti.aspects[a] }))} className="w-44" aria-label={ti.aspect} />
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
          <Button variant="primary" className="ml-auto" onClick={() => void generate()} loading={starting} disabled={!provider || prompt.trim().length < 3 || running}>
            <Sparkles className="h-3.5 w-3.5" /> {ti.generate}
          </Button>
        </div>
        {references.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label={ti.references}>
            {references.map((r, i) => (
              <span key={`${r.name}-${i}`} className="flex max-w-60 items-center gap-1 rounded-md border border-border bg-surface-2 py-0.5 pl-2 pr-1 text-small">
                <span className="truncate">{r.name}</span>
                <button type="button" aria-label={ti.removeReference(r.name)} title={ti.removeReference(r.name)} className="rounded p-0.5 text-subtle hover:text-fg" onClick={() => setReferences((cur) => cur.filter((_, x) => x !== i))}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {running && !chosen ? (
          <Running run={run} aspect={aspect} />
        ) : shown ? (
          <Result
            key={shown.id}
            image={shown}
            project={project ? { id: project.id, name: project.name } : null}
            draftKey={draftKey}
            onEdit={() => {
              setReferences(() => [imageReference(shown)]);
              setPrompt("");
            }}
            onDeleted={() => {
              setChosen(null);
              if (run?.images.some((i) => i.id === shown.id)) setRun(null);
            }}
          />
        ) : run?.status === "failed" ? (
          <ErrorBanner title={ti.failed}>{run.error}</ErrorBanner>
        ) : run?.status === "stopped" ? (
          <p className="text-body text-muted">{ti.stopped}</p>
        ) : null}

        {latest.isPending ? (
          <SkeletonRegion label={ti.loadingLatest} className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-16 rounded-md" />
            ))}
          </SkeletonRegion>
        ) : latest.data?.length ? (
          <section>
            <h3 className="mb-1.5 text-small text-muted">{ti.latest}</h3>
            <div className="flex flex-wrap gap-2">
              {latest.data.map((i) => (
                <ProviderImage key={i.id} image={i} className="h-16 max-w-28" draftKey={draftKey} projectId={projectId} onClick={() => setChosen(i)} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </Dialog>
  );
}

function Running({ run, aspect }: { run: ProviderRun; aspect: ImageAspect }) {
  const [stopping, setStopping] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <SkeletonRegion label={ti.generating(PROVIDER_NAMES[run.provider])} className="mx-auto max-h-80 max-w-full" style={{ aspectRatio: aspect.replace(":", " / "), height: "20rem" }}>
        <Skeleton className="h-full w-full rounded-md" />
      </SkeletonRegion>
      <div className="flex items-center gap-3">
        <ProviderTile id={run.provider} size="md" />
        <div className="min-w-0 flex-1">
          <div className="text-body">{ti.generating(PROVIDER_NAMES[run.provider])}</div>
          <div className="text-small text-muted">{run.steps.at(-1)?.kind === "retry" ? t.providers.run.steps.retry : ti.generatingHint}</div>
        </div>
        <Button
          size="sm"
          variant="outline"
          loading={stopping}
          onClick={() => {
            setStopping(true);
            call("providers.stopRun", { runId: run.id })
              .catch((e: unknown) => toast.error(t.providers.run.stopFailed, errorMessage(e)))
              .finally(() => setStopping(false));
          }}
        >
          <Square className="h-3 w-3 fill-current" /> {ti.stop}
        </Button>
      </div>
    </div>
  );
}

function Result({ image, project, draftKey, onEdit, onDeleted }: { image: GeneratedImage; project: { id: string; name: string } | null; draftKey: string | null; onEdit: () => void; onDeleted: () => void }) {
  const qc = useQueryClient();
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
      onDeleted();
      void qc.invalidateQueries({ queryKey: keys.providerImages });
    } catch (e) {
      toast.error(ti.deleteFailed, errorMessage(e));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ProviderImage image={image} className="mx-auto max-h-80 max-w-full" draftKey={draftKey} projectId={project?.id ?? null} />
      <div className="flex flex-wrap items-center gap-1.5">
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
