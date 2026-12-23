import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject, type WheelEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CornerDownRight } from "lucide-react";
import type { SessionQuestion } from "@forge/protocol";
import { contextItems } from "@/lib/context-menu";
import { call, keys } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChatItem } from "./chat-items";
import { t } from "@/i18n";

/** Distance of two marks; less when the questions would not fit the height. */
const STEP = 7;
/** Marks closer than this run into one line: then only every n-th is drawn, the pointer still reaches all. */
const MIN_GAP = 4;
/** Wheel travel for one question: less than a notch of any mouse, so each notch counts; a trackpad collects it. */
const WHEEL_STEP = 50;
/** At most one question in this time (ms), so a trackpad's swing does not rush through all of them. */
const WHEEL_GAP = 40;
const CARD_HEIGHT = 100;
const LOADING_MARKS = 8;
const ICON = "h-3.5 w-3.5";

/** The questions on screen, as positions in the list: from the one whose answer is at the top to the last one visible. */
export type SeqRange = { from: number; to: number };

/** The user's questions in loaded rows, each with the last text of its answer. Messages FORGE sent do not count. */
export function questionsOf(items: ChatItem[]): SessionQuestion[] {
  const out: SessionQuestion[] = [];
  for (const it of items) {
    if (it.kind === "user" && !it.auto) out.push({ seq: it.seq, text: it.text, answer: null });
    else if (it.kind === "assistant" && it.text.trim() && out.length) out[out.length - 1]!.answer = it.text;
  }
  return out;
}

/** Markdown reads badly in two lines of preview: without its marks and line breaks. */
export const previewText = (text: string) =>
  text
    .slice(0, 600)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`]+/g, "")
    .replace(/[#>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const steppers = new Map<string, (dir: -1 | 1) => void>();
/** Jumps to the question before or after the one on screen; null while the session's chat shows no rail. */
export const questionStepper = (sessionId: string) => steppers.get(sessionId) ?? null;

export function questionMenuItems(sessionId: string) {
  const step = questionStepper(sessionId);
  if (!step) return [];
  return [
    { label: t.chat.questions.previous, icon: <ArrowUp className={ICON} />, onSelect: () => step(-1) },
    { label: t.chat.questions.next, icon: <ArrowDown className={ICON} />, onSelect: () => step(1) },
  ];
}

/**
 * A mark for every question of the session at the right edge of the chat, beside the scrollbar: pointing at one shows the question and
 * its answer, a click goes there, the wheel goes from question to question, starting at the mark under the pointer. Questions older than the loaded history come from the sidecar.
 */
export function QuestionRail({ sessionId, items, hasOlder, oldestSeq, scrollRef, visible, onEnd }: { sessionId: string; items: ChatItem[]; hasOlder: boolean; oldestSeq: number | undefined; scrollRef: RefObject<HTMLDivElement | null>; visible: () => SeqRange | null; /** the wheel turned on past the last question */ onEnd: () => void }) {
  const m = t.chat.questions;
  const loaded = useMemo(() => questionsOf(items), [items]);
  // An edited prompt may have replaced older questions: they are asked for anew then.
  const edited = useMemo(() => items.reduce((seq, it) => (it.kind === "user" && it.edited ? it.seq : seq), 0), [items]);
  const older = useQuery({ queryKey: keys.sessionQuestions(sessionId, edited), queryFn: () => call("sessions.questions", { sessionId }), enabled: hasOlder, staleTime: Infinity });
  const questions = useMemo(() => (hasOlder && oldestSeq !== undefined ? [...(older.data ?? []).filter((q) => q.seq < oldestSeq), ...loaded] : loaded), [hasOlder, oldestSeq, older.data, loaded]);
  const loading = hasOlder && older.isPending;

  const boxRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [range, setRange] = useState<SeqRange | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const shown = questions.length > 1;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown]);

  // Follows the scrolling on its own, once per frame, so the thread is not rendered for it.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const next = visible();
      setRange((r) => (r?.from === next?.from && r?.to === next?.to ? r : next));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
    };
  }, [scrollRef, visible]);

  const inView = (q: SessionQuestion) => !!range && q.seq >= range.from && q.seq <= range.to;
  const target = useRef<number | null>(null);
  const jump = useCallback(
    (q: SessionQuestion | undefined) => {
      if (!q) return;
      target.current = q.seq;
      useUi.getState().setFocusEvent({ sessionId, seq: q.seq });
    },
    [sessionId],
  );
  const step = useCallback(
    (dir: -1 | 1) => {
      const now = visible();
      // The question gone to last counts as long as it is on screen; its neighbours usually are too.
      const at = target.current !== null && now && target.current >= now.from && target.current <= now.to ? target.current : null;
      if (dir < 0) jump(questions.findLast((q) => (at !== null ? q.seq < at : q.seq <= (now?.from ?? Infinity))));
      else jump(questions.find((q) => q.seq > (at ?? now?.to ?? Infinity)));
    },
    [visible, questions, jump],
  );
  useEffect(() => {
    if (!shown) return;
    steppers.set(sessionId, step);
    return () => {
      if (steppers.get(sessionId) === step) steppers.delete(sessionId);
    };
  }, [sessionId, step, shown]);

  const wheel = useRef({ travel: 0, at: 0, y: 0, index: null as number | null });

  if (!shown) return null;

  const count = questions.length;
  const room = height - (loading ? LOADING_MARKS * STEP : 0);
  const gap = room > 0 ? Math.min(STEP, room / count) : STEP;
  const every = Math.max(1, Math.ceil(MIN_GAP / gap));
  const total = gap * count;
  const active = pointed === null ? null : Math.min(pointed, count - 1);
  const question = active === null ? undefined : questions[active];
  const markTop = (height - total) / 2 + (loading ? (LOADING_MARKS * STEP) / 2 : 0) + (active ?? 0) * gap;
  const now = active ?? Math.max(0, questions.findLastIndex(inView));

  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowUp: now - 1, ArrowDown: now + 1, Home: 0, End: count - 1 }[e.key];
    if (to !== undefined) setPointed(Math.max(0, Math.min(count - 1, to)));
    else if (e.key === "Enter" || e.key === " ") jump(questions[now]);
    else if (e.key === "Escape" && pointed !== null) setPointed(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const onWheel = (e: WheelEvent) => {
    const w = wheel.current;
    const delta = e.deltaY * (e.deltaMode === 0 ? 1 : WHEEL_STEP);
    if (Math.sign(delta) !== Math.sign(w.travel)) w.travel = 0;
    w.travel += delta;
    if (Math.abs(w.travel) < WHEEL_STEP || e.timeStamp - w.at < WHEEL_GAP) return;
    const down = w.travel > 0;
    w.travel = 0;
    w.at = e.timeStamp;
    const dir = down ? 1 : -1;
    let next: number;
    if (w.index === null) {
      // It starts at the mark under the pointer: there first, and on from it when the chat is there already.
      const start = active ?? now;
      const range = visible();
      const there = target.current === questions[start]!.seq && !!range && target.current >= range.from && target.current <= range.to;
      next = there ? start + dir : start;
    } else next = w.index + dir;
    w.y = e.clientY;
    w.index = Math.max(0, Math.min(count - 1, next));
    setPointed(w.index);
    if (next < count) return jump(questions[w.index]);
    target.current = null;
    onEnd();
  };

  return (
    <div ref={boxRef} className="pointer-events-none absolute inset-y-8 right-2.5 z-20 flex w-6 flex-col justify-center">
      {loading && (
        <div role="status" aria-label={m.loading} className="shrink-0">
          {Array.from({ length: LOADING_MARKS }, (_, i) => (
            <div key={i} className="flex items-center justify-end pr-1" style={{ height: STEP }}>
              <Skeleton className="h-0.5 w-1.5" />
            </div>
          ))}
        </div>
      )}
      <div
        role="slider"
        aria-orientation="vertical"
        aria-label={m.label}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={now + 1}
        aria-valuetext={previewText(questions[now]!.text) || m.noText}
        tabIndex={0}
        className="pointer-events-auto relative shrink-0 cursor-pointer rounded-sm"
        style={{ height: total }}
        onPointerMove={(e) => {
          // A hand on the wheel trembles: only a real move takes the preview back to the pointer.
          if (wheel.current.index !== null && Math.abs(e.clientY - wheel.current.y) < STEP) return;
          wheel.current.index = null;
          setPointed(Math.max(0, Math.min(count - 1, Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / gap))));
        }}
        onPointerLeave={() => {
          wheel.current.index = null;
          setPointed(null);
        }}
        onBlur={() => setPointed(null)}
        onKeyDown={onKeyDown}
        onWheel={onWheel}
        onClick={() => jump(question)}
        onContextMenu={contextItems(() => [...(question ? [{ label: m.jump, icon: <CornerDownRight className={ICON} />, onSelect: () => jump(question) }] : []), ...questionMenuItems(sessionId)])}
      >
        {questions.map((q, i) => {
          const current = inView(q);
          if (i % every !== 0 && i !== active && !current) return null;
          const away = active === null ? Infinity : Math.abs(i - active);
          return (
            <span
              key={q.seq}
              aria-hidden
              data-question={q.seq}
              data-current={current || undefined}
              className={cn("absolute right-1 h-0.5 rounded-full transition-[width,background-color] duration-120", away === 0 ? "w-3.5 bg-fg" : cn(away === 1 ? "w-2.5" : "w-1.5", current ? "bg-fg" : "bg-subtle/50"))}
              style={{ top: i * gap + gap / 2 - 1 }}
            />
          );
        })}
      </div>
      {question && (
        <div aria-hidden className="absolute right-7 w-72 animate-fade-in rounded-lg border border-border bg-surface-2 px-3 py-2.5 shadow-xl" style={{ top: Math.max(0, Math.min(markTop - CARD_HEIGHT / 3, height - CARD_HEIGHT)) }}>
          <div className="truncate text-small font-semibold text-fg">{previewText(question.text) || m.noText}</div>
          <div className="mt-1 line-clamp-3 text-small text-muted">{question.answer ? previewText(question.answer) : m.noAnswer}</div>
        </div>
      )}
    </div>
  );
}
