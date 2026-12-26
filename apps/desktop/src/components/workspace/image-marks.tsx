import { useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from "react";
import { findImageMarks, type ImageMark } from "@forge/protocol";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/** Puts marks for these images in place of the selection, with a space to their neighbours; `caret` lands behind them. */
export function insertImageMarks(cur: string, from: number, to: number, numbers: readonly number[]): { text: string; caret: number } {
  const before = cur.slice(0, from);
  const after = cur.slice(to);
  const marks = numbers.map((n) => t.chat.attachments.mark(n)).join(" ");
  const head = `${before}${before && !/\s$/.test(before) ? " " : ""}${marks}`;
  return { text: `${head}${/^\s/.test(after) ? "" : " "}${after}`, caret: head.length + 1 };
}

/** Backspace right behind a mark or Delete right before one takes it whole; null when there is none. */
export function deleteImageMark(text: string, caret: number, key: string, count: number): { text: string; caret: number } | null {
  const m = findImageMarks(text, count).find((x) => (key === "Backspace" ? x.end === caret : key === "Delete" && x.start === caret));
  return m ? { text: text.slice(0, m.start) + text.slice(m.end), caret: m.start } : null;
}

interface MarksOptions {
  field: RefObject<HTMLTextAreaElement | null>;
  /** the draft's text right now, also between two renders */
  read: () => string;
  write: (text: string, caret: number) => void;
  /** images that have a number */
  count: number;
}

/** The marks of attached images in a composer's text ("[Bild #1]"), and which image is pointed at right now. */
export function useImageMarks({ field, read, write, count }: MarksOptions) {
  const [hot, setHot] = useState<number | null>(null);
  const insert = (numbers: readonly number[]) => {
    const el = field.current;
    const cur = read();
    // A field nobody has been in yet reports 0: there the mark goes to the end.
    const inside = !!el && (document.activeElement === el || el.selectionStart > 0);
    const next = insertImageMarks(cur, inside ? el.selectionStart : cur.length, inside ? el.selectionEnd : cur.length, numbers);
    write(next.text, next.caret);
  };
  /** true when the key took a mark out */
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const el = e.currentTarget;
    if ((e.key !== "Backspace" && e.key !== "Delete") || !count || el.selectionStart !== el.selectionEnd || e.nativeEvent.isComposing) return false;
    const next = deleteImageMark(el.value, el.selectionStart, e.key, count);
    if (!next) return false;
    e.preventDefault();
    write(next.text, next.caret);
    return true;
  };
  return { hot, setHot, insert, onKey };
}

/** For the copy behind the composer's field: only color, or it would no longer line up with what is typed. */
export function composerImageMark(label: string, image: number, hot: boolean): ReactNode {
  return (
    <span data-image={image} className={cn("rounded-sm transition-colors duration-120", hot ? "bg-accent text-accent-fg" : "bg-accent-soft text-accent")}>
      {label}
    </span>
  );
}

/** The image whose mark lies under the pointer; the field covers its colored copy, so the copy is asked. */
export function imageMarkAt(e: MouseEvent, copy: HTMLElement | null): number | null {
  for (const el of copy?.querySelectorAll<HTMLElement>("[data-image]") ?? [])
    for (const r of el.getClientRects()) if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return Number(el.dataset.image);
  return null;
}

/** A mark in a sent message; pointing at it lights up the image below and the other way round. */
export function SentImageMark({ label, mark, hot = null, onHot }: { label: string; mark: ImageMark; hot?: number | null; onHot?: (image: number | null) => void }) {
  return (
    <span
      onMouseEnter={onHot && (() => onHot(mark.image))}
      onMouseLeave={onHot && (() => onHot(null))}
      className={cn("rounded-sm px-1 transition-colors duration-120", hot === mark.image ? "bg-accent text-accent-fg" : "bg-accent-soft text-accent")}
    >
      {label}
    </span>
  );
}
