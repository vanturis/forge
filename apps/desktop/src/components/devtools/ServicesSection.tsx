import { useState } from "react";
import { Copy, ExternalLink, Pencil, Play, Plus, RotateCw, Square, Trash2 } from "lucide-react";
import { MAX_DEV_SERVICES, type DevServerState, type DevService, type DevToolsConfig, type Project } from "@forge/protocol";
import { PICK_FRAME } from "@/components/ui/bar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DevServerPanel, hostOf, useDevActions } from "@/components/workspace/DevServer";
import { contextItems } from "@/lib/context-menu";
import { openExternal } from "@/lib/native";
import { useDevServices } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const m = t.devtools.services;
const ICON = "h-3.5 w-3.5";
const EMPTY: DevService = { id: "", name: "", command: "", cwd: "", env: "", url: null, withDevServer: false };

export function serviceTone(s: DevServerState | undefined): string {
  if (s?.status === "running") return "bg-success";
  return s?.status === "failed" || (s?.status === "exited" && s.exitCode !== 0) ? "bg-danger" : "bg-subtle";
}

const idFor = (name: string, taken: readonly string[]) => {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "p";
  for (let n = 1; ; n++) {
    const id = n === 1 ? slug : `${slug}-${n}`;
    if (!taken.includes(id)) return id;
  }
};

/** Processes that run beside the dev server, whatever they are written in: the list on the left, the output of the chosen one on the right. */
export function ServicesSection({ project, config, save }: { project: Project; config: DevToolsConfig; save: (services: DevService[]) => Promise<boolean> }) {
  const list = config.services;
  const states = new Map((useDevServices(project.id).data ?? []).map((s) => [s.service, s]));
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<DevService | null>(null);
  const [removing, setRemoving] = useState<DevService | null>(null);
  const current = list.find((s) => s.id === picked) ?? list[0];

  const store = async (s: DevService) => {
    const next = s.id ? list.map((x) => (x.id === s.id ? s : x)) : [...list, { ...s, id: idFor(s.name, list.map((x) => x.id)) }];
    if (!(await save(next))) return;
    setPicked(next.find((x) => x.name === s.name)?.id ?? null);
    setEditing(null);
  };

  return (
    <>
      {!list.length ? (
        <div className="flex items-center gap-4 rounded-xl border border-border bg-surface px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">{m.none}</p>
            <p className="mt-0.5 text-small text-muted">{m.noneHint}</p>
          </div>
          <Button variant="primary" onClick={() => setEditing(EMPTY)}>
            <Plus className={ICON} /> {m.add}
          </Button>
        </div>
      ) : (
        <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3 @3xl:grid-cols-[17rem_minmax(0,1fr)] @3xl:grid-rows-1">
          <div className="flex max-h-48 min-h-0 flex-col gap-1 overflow-y-auto @3xl:max-h-none">
            {list.map((s) => (
              <ServiceRow key={s.id} project={project} service={s} state={states.get(s.id)} active={s === current} onPick={() => setPicked(s.id)} onEdit={() => setEditing(s)} onRemove={() => setRemoving(s)} onCopy={() => setEditing({ ...s, id: "", name: "" })} />
            ))}
            <Button size="sm" variant="ghost" className="mt-1 self-start" disabled={list.length >= MAX_DEV_SERVICES} onClick={() => setEditing(EMPTY)}>
              <Plus className={ICON} /> {m.add}
            </Button>
          </div>
          <div className="min-h-0 overflow-hidden rounded-xl border border-border bg-bg">{current && <DevServerPanel key={current.id} project={project} service={current.id} />}</div>
        </div>
      )}
      {editing && <ServiceDialog key={editing.id || "neu"} service={editing} taken={list.filter((x) => x.id !== editing.id).map((x) => x.name.toLowerCase())} onClose={() => setEditing(null)} onSave={store} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={m.removeTitle(removing?.name ?? "")}
        description={m.removeText}
        confirmLabel={m.remove}
        danger
        onConfirm={async () => {
          if (removing) await save(list.filter((x) => x.id !== removing.id));
        }}
      />
    </>
  );
}

function ServiceRow({ project, service, state, active, onPick, onEdit, onRemove, onCopy }: { project: Project; service: DevService; state: DevServerState | undefined; active: boolean; onPick: () => void; onEdit: () => void; onRemove: () => void; onCopy: () => void }) {
  const { start, stop } = useDevActions(project.id, service.id);
  const running = state?.status === "running";
  const w = t.workspace.devServer;
  return (
    <div
      className={cn("group relative flex h-12 shrink-0 items-center gap-2.5 px-3", active ? PICK_FRAME : "rounded-md transition-colors duration-120 hover:bg-surface-2")}
      onContextMenu={contextItems(() => [
        { label: running ? w.stop : w.start, icon: running ? <Square className={ICON} /> : <Play className={ICON} />, onSelect: () => void (running ? stop() : start()) },
        ...(running ? [{ label: w.restart, icon: <RotateCw className={ICON} />, onSelect: () => void stop().then(start) }] : []),
        ...(state?.url ? [{ label: t.devtools.chip.open, icon: <ExternalLink className={ICON} />, hint: hostOf(state.url), onSelect: () => void openExternal(state.url!) }] : []),
        { label: m.edit, icon: <Pencil className={ICON} />, onSelect: onEdit },
        { label: m.duplicate, icon: <Copy className={ICON} />, onSelect: onCopy },
        { label: m.remove, icon: <Trash2 className={ICON} />, danger: true, onSelect: onRemove },
      ])}
    >
      <button onClick={onPick} onDoubleClick={onEdit} aria-current={active ? "true" : undefined} aria-label={service.name} title={service.command} className="absolute inset-0 rounded-md" />
      <span aria-hidden className={cn("pointer-events-none relative h-1.5 w-1.5 shrink-0 rounded-full", serviceTone(state))} />
      <span className="pointer-events-none relative min-w-0 flex-1">
        <span className="block truncate text-body font-medium">{service.name}</span>
        <span className="block truncate font-mono text-caption text-subtle">{state?.url && running ? hostOf(state.url) : service.command}</span>
      </span>
      <Button size="icon-sm" variant="ghost" className="relative opacity-0 focus-visible:opacity-100 group-hover:opacity-100" onClick={onEdit} aria-label={m.editNamed(service.name)} title={m.edit}>
        <Pencil className={ICON} />
      </Button>
      <Button size="icon-sm" variant="ghost" className="relative" onClick={() => void (running ? stop() : start())} aria-label={running ? m.stopNamed(service.name) : m.startNamed(service.name)} title={running ? w.stop : w.start}>
        {running ? <Square className="h-3 w-3 fill-current" /> : <Play className={ICON} />}
      </Button>
    </div>
  );
}

function ServiceDialog({ service, taken, onClose, onSave }: { service: DevService; taken: readonly string[]; onClose: () => void; onSave: (s: DevService) => Promise<void> }) {
  const [s, setS] = useState(service);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<DevService>) => setS((cur) => ({ ...cur, ...patch }));
  const double = taken.includes(s.name.trim().toLowerCase());
  const ready = !!s.name.trim() && !!s.command.trim() && !double;
  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    await onSave({ ...s, name: s.name.trim(), command: s.command.trim(), cwd: s.cwd.trim(), url: s.url?.trim() || null });
    setSaving(false);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={service.id ? m.editTitle : m.addTitle}
      description={m.dialogText}
      footer={
        <>
          <Button onClick={onClose}>{m.cancel}</Button>
          <Button variant="primary" disabled={!ready} loading={saving} onClick={() => void submit()}>
            {m.save}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label={m.name} hint={double ? m.nameTaken : undefined}>
          <Input autoFocus value={s.name} maxLength={60} placeholder={m.namePlaceholder} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label={m.command}>
          <Input value={s.command} maxLength={2000} placeholder="php artisan queue:work" className="font-mono text-small" spellCheck={false} onChange={(e) => set({ command: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={m.folder} hint={m.folderHint}>
            <Input value={s.cwd} maxLength={500} placeholder="apps/api" className="font-mono text-small" spellCheck={false} onChange={(e) => set({ cwd: e.target.value })} />
          </Field>
          <Field label={m.url} hint={m.urlHint}>
            <Input value={s.url ?? ""} maxLength={500} placeholder="http://localhost:8080" className="font-mono text-small" spellCheck={false} onChange={(e) => set({ url: e.target.value })} />
          </Field>
        </div>
        <Field label={m.env}>
          <Textarea value={s.env} rows={3} maxLength={20_000} placeholder="QUEUE=default" className="font-mono text-small" spellCheck={false} onChange={(e) => set({ env: e.target.value })} />
        </Field>
        <div className="flex items-center justify-between gap-4 text-body">
          {m.withDevServer}
          <Switch checked={s.withDevServer} onChange={(withDevServer) => set({ withDevServer })} label={m.withDevServer} />
        </div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
