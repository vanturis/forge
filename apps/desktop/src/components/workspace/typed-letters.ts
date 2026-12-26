import { useEffect, useState } from "react";

/** Text that has just come into the field; `id` tells two letters at the same place apart. */
export interface FreshText {
  id: number;
  start: number;
  end: number;
  fresh: true;
}

/** As long as .typed-letter runs in styles.css, and a moment to spare. */
const FRESH_MS = 240;
/** Even with a key held down the oldest of them are through by then. */
const MAX_FRESH = 10;
/** A longer paste is there at once, and a long draft is not laid out twice for the sake of a letter. */
const MAX_INSERT = 400;
const MAX_TEXT = 6000;

const NONE: FreshText[] = [];
/** Joins the letter before it: on its own it would be drawn wrong. */
const JOINS = /^(?:\p{M}|\u200d|\p{Emoji_Modifier}|[\udc00-\udfff])/u;

/** What of `next` is new against `prev`, together with what was new before and is still there. */
export function freshAfter(prev: string, next: string, fresh: readonly FreshText[], id: number): FreshText[] {
  if (!next || next.length > MAX_TEXT) return NONE;
  let start = 0;
  const shorter = Math.min(prev.length, next.length);
  while (start < shorter && prev[start] === next[start]) start++;
  let same = 0;
  while (same < shorter - start && prev[prev.length - 1 - same] === next[next.length - 1 - same]) same++;
  const end = next.length - same;
  const until = prev.length - same;
  const kept = fresh.flatMap((f) => (f.end <= start ? [f] : f.start >= until ? [{ ...f, start: f.start + end - until, end: f.end + end - until }] : []));
  const added = next.slice(start, end);
  // Another draft, a message from the history, a template: nothing of it was typed.
  const replaced = !!prev && start === 0 && same === 0;
  if (!added.trim() || added.length > MAX_INSERT || JOINS.test(added) || JOINS.test(next.slice(end)) || replaced) return kept.length ? kept : NONE;
  return [...kept, { id, start, end, fresh: true as const }].sort((a, b) => a.start - b.start).slice(-MAX_FRESH);
}

/** The letters that have just been typed (or dictated, or pasted) into the draft `key`, until they have faded in. */
export function useFreshText(text: string, key: string): FreshText[] {
  const [state, setState] = useState({ text, key, fresh: NONE, id: 0 });
  let now = state;
  if (state.text !== text || state.key !== key) {
    now = { text, key, fresh: state.key === key ? freshAfter(state.text, text, state.fresh, state.id + 1) : NONE, id: state.id + 1 };
    setState(now);
  }
  const { fresh } = now;
  useEffect(() => {
    if (!fresh.length) return;
    const timer = setTimeout(() => setState((s) => (s.fresh === fresh ? { ...s, fresh: NONE } : s)), FRESH_MS);
    return () => clearTimeout(timer);
  }, [fresh]);
  return fresh;
}

/** Marks of the text and fresh letters in one list; a mark keeps its own look. */
export function withFresh<M extends { start: number; end: number }>(marks: readonly M[], fresh: readonly FreshText[]): Array<M | FreshText> {
  const free = fresh.filter((f) => !marks.some((m) => m.start < f.end && f.start < m.end));
  return [...marks, ...free].sort((a, b) => a.start - b.start);
}
