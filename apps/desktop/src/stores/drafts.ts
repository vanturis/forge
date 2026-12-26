import { create } from "zustand";
import { renumberImages, shiftSpans, withoutImageMarks, type AgentId, type Attachment, type TextSpan } from "@forge/protocol";
import { EXTERNAL_PREFIX, splitActive } from "./ui";

export interface PendingFile {
  id: string;
  name: string;
  attachment: Attachment;
  /** object URL for pasted images */
  preview: string | null;
  isImage: boolean;
}

/** Choices for a session that has not started yet; undefined means "not picked", so project defaults apply. */
export interface DraftOptions {
  planOnly?: boolean;
  /** who leads the session */
  agent?: AgentId;
  model?: string | null;
  effort?: string | null;
}

interface Draft {
  text: string;
  files: PendingFile[];
  options: DraftOptions;
  /** ids of the attached images in the order of their numbers ("[Bild #1]"), also of those still uploading */
  images?: string[];
  /** names of AI providers in the text that are only words here; they move along while the text changes */
  plain?: TextSpan[];
}

interface DraftState {
  drafts: Record<string, Draft>;
  setText: (key: string, text: string) => void;
  setPlain: (key: string, plain: TextSpan[]) => void;
  /** Whatever happens to the images, their marks in the text follow. */
  updateFiles: (key: string, fn: (cur: PendingFile[]) => PendingFile[]) => void;
  /** Keeps the next number for an image that is still uploading, and returns it. */
  reserveImage: (key: string, id: string) => number;
  /** The image did not make it: its mark goes. */
  releaseImage: (key: string, id: string) => void;
  setOptions: (key: string, patch: DraftOptions) => void;
  clear: (key: string) => void;
  /** Drops text and files, the chosen program and model stay. The returned function brings them back, unless something new was written since. */
  discard: (key: string) => () => void;
}

const EMPTY: Draft = { text: "", files: [], options: {} };

/**
 * Draft key of the composer: the session id, or the project plus the terminal session to adopt. A new
 * session in a split pane (`pane`) has its own draft, apart from one in the main chat of the same project.
 */
export function draftKey(projectId: string, sessionId: string | null, resumeClaudeSessionId?: string, pane?: string | null): string {
  return sessionId ?? `new:${projectId}:${resumeClaudeSessionId ?? ""}${pane ? `:${pane}` : ""}`;
}

/** Draft key of whatever the chat of a project currently shows (activeSession value of the UI store). */
export function activeDraftKey(projectId: string, active: string | null | undefined): string {
  const { sessionId, externalId } = splitActive(active);
  return draftKey(projectId, sessionId, externalId ?? undefined);
}

const unsent = (d: Draft | undefined): d is Draft => !!d && (d.text.trim() !== "" || d.files.length > 0);

/** Keys of the drafts with something unsent in them, in the order they were begun. */
export function unsentDrafts(drafts: Record<string, Draft>): string[] {
  return Object.keys(drafts).filter((key) => unsent(drafts[key]));
}

/** What a draft is recognised by in a list: its first line, else its first file; null without anything unsent. */
export function draftTitle(draft: Draft | undefined): string | null {
  if (!unsent(draft)) return null;
  const line = withoutImageMarks(draft.text).split("\n").find((l) => l.trim());
  return (line ?? draft.files[0]?.name ?? draft.text).trim().slice(0, 120);
}

export interface NewChatDraft {
  key: string;
  projectId: string;
  /** activeSession value that opens it: null, or the terminal session it continues */
  active: string | null;
}

/** The new session of a project's main chat behind a draft key; null for a session's own draft and for those of split panes. */
export function newChatDraft(key: string): NewChatDraft | null {
  const m = /^new:([^:]+):([^:]*)$/.exec(key);
  return m ? { key, projectId: m[1]!, active: m[2] ? EXTERNAL_PREFIX + m[2] : null } : null;
}

/** The FORGE session behind a draft key; null for a new session and for a subagent's field. */
export const draftSessionId = (key: string): string | null => (key.includes(":") ? null : key);

export const NO_FILES: PendingFile[] = [];
export const NO_OPTIONS: DraftOptions = {};
export const NO_PLAIN: TextSpan[] = [];
export const NO_IMAGES: string[] = [];

const withText = (cur: Draft, text: string): Draft => ({ ...cur, text, ...(cur.plain?.length ? { plain: shiftSpans(cur.text, text, cur.plain) } : {}) });

/** The draft with these images; the marks in the text move to the new numbers, those of images that are gone go too. */
function withImages(cur: Draft, images: string[]): Draft {
  const old = cur.images ?? NO_IMAGES;
  if (images.length === old.length && images.every((id, i) => id === old[i])) return cur;
  const text = renumberImages(cur.text, (n) => {
    const id = old[n - 1];
    if (id === undefined) return n;
    const at = images.indexOf(id);
    return at < 0 ? null : at + 1;
  });
  return { ...(text === cur.text ? cur : withText(cur, text)), images };
}

function withFiles(cur: Draft, files: PendingFile[]): Draft {
  const had = new Set(cur.files.map((f) => f.id));
  const has = new Set(files.map((f) => f.id));
  // Neither here before nor now: still uploading, the number is kept.
  const kept = (cur.images ?? NO_IMAGES).filter((id) => has.has(id) || !had.has(id));
  const images = [...kept, ...files.filter((f) => f.isImage && !kept.includes(f.id)).map((f) => f.id)];
  // Uploads finish in any order; the images go out in the order of their numbers.
  const inOrder = files.filter((f) => f.isImage).sort((a, b) => images.indexOf(a.id) - images.indexOf(b.id));
  let i = 0;
  return { ...withImages(cur, images), files: files.map((f) => (f.isImage ? inOrder[i++]! : f)) };
}

/** Unsent composer input per session, so switching sessions does not lose it. Kept in memory only. */
export const useDrafts = create<DraftState>((set, get) => ({
  drafts: {},
  setText: (key, text) =>
    set((s) => {
      const cur = s.drafts[key] ?? EMPTY;
      return { drafts: { ...s.drafts, [key]: withText(cur, text) } };
    }),
  setPlain: (key, plain) => set((s) => ({ drafts: { ...s.drafts, [key]: { ...(s.drafts[key] ?? EMPTY), plain } } })),
  updateFiles: (key, fn) =>
    set((s) => {
      const cur = s.drafts[key] ?? EMPTY;
      return { drafts: { ...s.drafts, [key]: withFiles(cur, fn(cur.files)) } };
    }),
  reserveImage: (key, id) => {
    const cur = get().drafts[key] ?? EMPTY;
    const images = [...(cur.images ?? NO_IMAGES), id];
    set((s) => ({ drafts: { ...s.drafts, [key]: { ...cur, images } } }));
    return images.length;
  },
  releaseImage: (key, id) =>
    set((s) => {
      const cur = s.drafts[key] ?? EMPTY;
      return { drafts: { ...s.drafts, [key]: withImages(cur, (cur.images ?? NO_IMAGES).filter((x) => x !== id)) } };
    }),
  setOptions: (key, patch) =>
    set((s) => {
      const cur = s.drafts[key] ?? EMPTY;
      return { drafts: { ...s.drafts, [key]: { ...cur, options: { ...cur.options, ...patch } } } };
    }),
  clear: (key) =>
    set((s) => {
      const next = { ...s.drafts };
      delete next[key];
      return { drafts: next };
    }),
  discard: (key) => {
    const before = get().drafts[key];
    if (!before) return () => {};
    set((s) => ({ drafts: { ...s.drafts, [key]: { ...EMPTY, options: before.options } } }));
    return () => {
      if (!unsent(get().drafts[key])) set((s) => ({ drafts: { ...s.drafts, [key]: before } }));
    };
  },
}));
