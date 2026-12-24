import { useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CaseSensitive, ChevronDown, ChevronUp, Regex, Replace, Search, WholeWord, X, type LucideIcon } from "lucide-react";
import { Prec, type EditorState, type Extension } from "@codemirror/state";
import { closeSearchPanel, getSearchQuery, openSearchPanel, replaceAll, replaceNext, search, SearchQuery, setSearchQuery } from "@codemirror/search";
import { EditorView, keymap } from "@codemirror/view";
import { hasPrimaryModifier } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { Button } from "./button";

const m = t.ui.codeView.find;

/** Matches counted and stepped through; more is "10000+". */
const MATCH_LIMIT = 10_000;

interface Match {
  from: number;
  to: number;
}

export function matchesOf(state: EditorState, query: SearchQuery): Match[] {
  if (!query.valid) return [];
  const out: Match[] = [];
  const cursor = query.getCursor(state);
  for (let next = cursor.next(); !next.done && out.length < MATCH_LIMIT; next = cursor.next()) {
    const { from, to } = next.value as Match;
    // A pattern like "a*" also matches nothing at all.
    if (to > from) out.push({ from, to });
  }
  return out;
}

/** The bar floats over the text like the search in the chat, instead of CodeMirror's strip across the top. */
const theme = EditorView.theme({
  "& .cm-panels.cm-panels-top": { position: "absolute", top: "8px", left: "auto", right: "16px", width: "min(30rem, calc(100% - 2rem))", zIndex: "30", background: "transparent", color: "inherit", border: "none", fontFamily: "var(--font-sans)" },
  ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--color-accent) 30%, transparent)", borderRadius: "2px" },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "var(--color-accent)" },
  ".cm-searchMatch.cm-searchMatch-selected, .cm-searchMatch.cm-searchMatch-selected *": { color: "var(--color-accent-fg) !important" },
});

/**
 * Search in a CodeMirror editor (Ctrl+F) in the look of the chat's. CodeMirror keeps the query and marks the
 * matches; `bar` goes anywhere into the component around the editor, which must not load its own search keys.
 */
export function useCodeFind(): { extension: Extension; bar: ReactNode } {
  const [panel, setPanel] = useState<{ view: EditorView; dom: HTMLElement } | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const extension = useMemo(
    () => [
      search({
        createPanel: (view) => {
          const dom = document.createElement("div");
          return { dom, top: true, mount: () => setPanel({ view, dom }), destroy: () => setPanel(null) };
        },
      }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged || u.selectionSet || getSearchQuery(u.state) !== getSearchQuery(u.startState)) redraw();
      }),
      theme,
      Prec.high(
        keymap.of([
          { key: "Mod-f", run: openSearchPanel },
          { key: "F3", run: (view) => step(view, 1), shift: (view) => step(view, -1), preventDefault: true },
          { key: "Escape", run: closeSearchPanel },
        ]),
      ),
    ],
    [],
  );
  return { extension, bar: panel && createPortal(<FindBar view={panel.view} />, panel.dom) };
}

const show = (match: Match) => ({ selection: { anchor: match.from, head: match.to }, effects: EditorView.scrollIntoView(match.from, { y: "center" }), userEvent: "select.search" });

/** Goes to the next (1) or previous (-1) match as seen from the cursor; wraps around. */
function step(view: EditorView, d: 1 | -1): boolean {
  const list = matchesOf(view.state, getSearchQuery(view.state));
  if (!list.length) return false;
  const { from, to } = view.state.selection.main;
  const next = d === 1 ? (list.find((x) => x.from >= to) ?? list[0]!) : (list.findLast((x) => x.to <= from) ?? list.at(-1)!);
  view.dispatch(show(next));
  return true;
}

const TOGGLES: Array<{ key: "caseSensitive" | "wholeWord" | "regexp"; label: string; icon: LucideIcon }> = [
  { key: "caseSensitive", label: m.caseSensitive, icon: CaseSensitive },
  { key: "wholeWord", label: m.wholeWord, icon: WholeWord },
  { key: "regexp", label: m.regexp, icon: Regex },
];

const FIELD = "h-7 min-w-0 flex-1 bg-transparent px-1 text-body text-fg placeholder:text-subtle focus:outline-none";

function FindBar({ view }: { view: EditorView }) {
  const input = useRef<HTMLInputElement>(null);
  const { state } = view;
  const query = getSearchQuery(state);
  const matches = useMemo(() => matchesOf(state, query), [state.doc, query]); // eslint-disable-line react-hooks/exhaustive-deps -- the rest of the state does not change the matches
  const { from, to } = state.selection.main;
  const at = matches.findIndex((x) => x.from === from && x.to === to);
  const capped = matches.length >= MATCH_LIMIT ? "+" : "";

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const change = (patch: Partial<Pick<SearchQuery, "search" | "replace" | "caseSensitive" | "wholeWord" | "regexp">>) => {
    const { search, replace, caseSensitive, wholeWord, regexp } = query;
    const next = new SearchQuery({ search, replace, caseSensitive, wholeWord, regexp, literal: true, ...patch });
    const effect = setSearchQuery.of(next);
    // Like a browser: typing jumps to the first match from where the cursor is.
    const list = patch.replace === undefined ? matchesOf(state, next) : [];
    const first = list.find((x) => x.from >= from) ?? list[0];
    if (!first) return view.dispatch({ effects: effect });
    const jump = show(first);
    view.dispatch({ ...jump, effects: [effect, jump.effects] });
  };

  const close = () => {
    closeSearchPanel(view);
    view.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
    else if (e.key === "F3" || (e.key === "Enter" && e.target === input.current)) step(view, e.shiftKey ? -1 : 1);
    else if (hasPrimaryModifier(e) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") input.current?.select();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const count = !query.search ? null : !query.valid ? <span className="text-danger">{m.invalid}</span> : !matches.length ? m.noHits : at < 0 ? m.count(matches.length, capped) : m.position(at + 1, matches.length, capped);

  return (
    <div role="search" aria-label={m.label} onKeyDown={onKeyDown} className="flex animate-drop-in flex-col overflow-hidden rounded-lg border border-border bg-surface-2 shadow-xl">
      <div className="flex items-center gap-0.5 py-1 pl-2.5 pr-1">
        <Search className="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden />
        {/* main-field: where CodeMirror puts the cursor on a second Ctrl+F */}
        <input ref={input} main-field="true" value={query.search} onChange={(e) => change({ search: e.target.value })} placeholder={m.label} aria-label={m.query} spellCheck={false} className={FIELD} />
        <span className="shrink-0 whitespace-nowrap px-1.5 text-small tabular-nums text-muted" aria-live="polite">
          {count}
        </span>
        {TOGGLES.map(({ key, label, icon: Icon }) => (
          <Button
            key={key}
            size="icon-sm"
            variant="ghost"
            title={label}
            aria-label={label}
            aria-pressed={query[key]}
            className={cn(query[key] && "bg-accent-soft text-fg")}
            onClick={() => {
              change({ [key]: !query[key] });
              input.current?.focus();
            }}
          >
            <Icon className="h-4 w-4" />
          </Button>
        ))}
        <span className="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden />
        <Button size="icon-sm" variant="ghost" title={m.previousTitle} aria-label={m.previous} disabled={!matches.length} onClick={() => step(view, -1)}>
          <ChevronUp className="h-4 w-4" />
        </Button>
        <Button size="icon-sm" variant="ghost" title={m.nextTitle} aria-label={m.next} disabled={!matches.length} onClick={() => step(view, 1)}>
          <ChevronDown className="h-4 w-4" />
        </Button>
        <Button size="icon-sm" variant="ghost" title={m.closeTitle} aria-label={m.close} onClick={close}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      {!state.readOnly && (
        <div className="flex items-center gap-1 line-t py-1 pl-2.5 pr-1">
          <Replace className="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden />
          <input
            value={query.replace}
            onChange={(e) => change({ replace: e.target.value })}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              replaceNext(view);
            }}
            placeholder={m.replaceWith}
            aria-label={m.replaceWith}
            spellCheck={false}
            className={FIELD}
          />
          <Button size="sm" variant="ghost" disabled={!matches.length} onClick={() => replaceNext(view)}>
            {m.replace}
          </Button>
          <Button size="sm" variant="ghost" disabled={!matches.length} onClick={() => replaceAll(view)}>
            {m.replaceAll}
          </Button>
        </div>
      )}
    </div>
  );
}
