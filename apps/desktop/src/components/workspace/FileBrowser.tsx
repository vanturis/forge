import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { Copy, FileText, FolderSearch, Search, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Project } from "@forge/protocol";
import { projectFilesQuery } from "@/components/layout/palette-sources";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadError } from "@/components/ui/load-error";
import { ListSkeleton } from "@/components/ui/skeleton";
import { contextItems, copyText } from "@/lib/context-menu";
import { hasPrimaryModifier } from "@/lib/platform";
import { dialogOpen } from "@/lib/shortcuts";
import { useUi } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { FileIcon } from "./file-icon";
import { revealInProject } from "./file-links";

const m = t.workspace.files;
const PAGE = 80;

/** A file is mostly looked for by its name: those come before files that only lie in a matching folder. */
function rank(name: string, term: string): number {
  const at = name.toLowerCase().indexOf(term);
  return at < 0 ? 2 : at === 0 ? 0 : 1;
}

function Marked({ text, term }: { text: string; term: string }) {
  const at = text.toLowerCase().indexOf(term);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-xs bg-accent/30 text-fg">{text.slice(at, at + term.length)}</mark>
      {text.slice(at + term.length)}
    </>
  );
}

/** The Files tab also handles the shortcut outside the tree. The side panel shares it with the chat. */
export function FileBrowser({ project, findInFile, children }: { project: Pick<Project, "id" | "path">; findInFile?: RefObject<(() => void) | null>; children: ReactNode }) {
  const projectId = project.id;
  const tree = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [index, setIndex] = useState(0);
  const term = query.trim().replaceAll("\\", "/").toLowerCase();
  const files = useQuery({ ...projectFilesQuery(projectId), enabled: !!term });
  const matches = useMemo(() => {
    if (!term) return [];
    const ranked = (files.data ?? []).flatMap((f) => (f.path.toLowerCase().includes(term) ? [{ file: f, rank: rank(f.name, term) }] : []));
    return ranked.sort((a, b) => a.rank - b.rank).map((x) => x.file);
  }, [files.data, term]);
  const results = matches.slice(0, limit);
  const select = (path: string) => {
    field.current?.blur();
    useUi.getState().openFile(projectId, path);
  };
  const change = (text: string) => {
    setQuery(text);
    setLimit(PAGE);
    setIndex(0);
  };
  const focus = () => {
    field.current?.focus();
    field.current?.select();
  };
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !hasPrimaryModifier(event) || event.altKey || event.key.toLowerCase() !== "f" || dialogOpen()) return;
      const el = event.target instanceof Element ? event.target : null;
      const inside = !!el && tree.current?.contains(el);
      if (!inside && (!findInFile || el?.closest(".chat-surface, .xterm, .monaco-editor"))) return;
      if (!event.shiftKey && el?.closest(".cm-editor")) return;
      event.preventDefault();
      if (event.shiftKey || (inside && !el?.closest("[data-file-result], [data-file-entry]")) || !findInFile?.current) focus();
      else findInFile.current();
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [findInFile]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (query) change("");
      else field.current?.blur();
    } else if (e.key === "Enter" && results[index]) {
      e.preventDefault();
      select(results[index].path);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && results.length) {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      setIndex(next);
      tree.current?.querySelectorAll("[data-file-result]")[next]?.scrollIntoView?.({ block: "nearest" });
    }
  };

  return (
    <div
      ref={tree}
      className="flex min-h-0 flex-1 flex-col"
      onContextMenu={contextItems(() => [{ label: m.findFiles, hint: t.layout.actions.ctrl("F"), icon: <Search className="h-3.5 w-3.5" />, onSelect: () => requestAnimationFrame(focus) }])}
    >
      <div className="relative m-2 shrink-0">
        <Search className="pointer-events-none absolute left-2.5 top-2.25 h-3.5 w-3.5 text-subtle" aria-hidden />
        <Input
          ref={field}
          data-file-search={findInFile ? "tab" : "panel"}
          value={query}
          className="px-8 text-small"
          placeholder={m.findFiles}
          aria-label={m.findFiles}
          spellCheck={false}
          onChange={(e) => change(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {query && (
          <Button
            size="icon-sm"
            variant="ghost"
            className="absolute right-0.5 top-0.5"
            aria-label={m.clear}
            title={m.clear}
            onClick={() => {
              change("");
              focus();
            }}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <div className={cn("min-h-0 flex-1 overflow-y-auto pb-2", term && "hidden")}>{children}</div>
      {term && (
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {files.isPending ? (
            <ListSkeleton rows={5} />
          ) : files.isError ? (
            <LoadError query={files} instead />
          ) : !matches.length ? (
            <p className="px-2 py-3 text-small text-muted">{m.noFiles}</p>
          ) : (
            results.map((f, i) => (
              <button
                key={f.path}
                data-file-result
                title={f.path}
                className={cn("flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-2", i === index && "bg-surface-3 hover:bg-surface-3")}
                onContextMenu={contextItems(() => [
                  { label: t.workspace.fileTree.open, icon: <FileText className="h-3.5 w-3.5" />, onSelect: () => select(f.path) },
                  { label: t.workspace.fileTree.reveal, icon: <FolderSearch className="h-3.5 w-3.5" />, onSelect: () => void revealInProject(project.path, f.path) },
                  { label: t.workspace.fileTree.copyPath, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(f.path) },
                ])}
                onClick={() => {
                  setIndex(i);
                  select(f.path);
                }}
              >
                <span className="flex h-5 items-center">
                  <FileIcon name={f.name} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small leading-5 text-fg">
                    <Marked text={f.name} term={term} />
                  </span>
                  {f.path !== f.name && (
                    <span className="block truncate text-caption text-subtle">
                      <Marked text={f.path.slice(0, -f.name.length - 1)} term={term} />
                    </span>
                  )}
                </span>
              </button>
            ))
          )}
          {matches.length > limit && (
            <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => setLimit(limit + PAGE)}>
              {t.ui.showMore(Math.min(PAGE, matches.length - limit))}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
