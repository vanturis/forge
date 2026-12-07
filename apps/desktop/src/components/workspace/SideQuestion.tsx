import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Copy, MessageCircleQuestion, X } from "lucide-react";
import { call } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { contextItems, copyText } from "@/lib/context-menu";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Markdown } from "./Markdown";
import { t } from "@/i18n";

/** The question of "/btw <question>" as typed in the composer; "" for a bare "/btw"; null for anything else. */
export function sideQuestionText(text: string): string | null {
  const m = /^\/btw(?:\s+([\s\S]*))?$/i.exec(text.trim());
  return m ? (m[1] ?? "").trim() : null;
}

type SideState = { id: number; question: string } & ({ status: "loading" } | { status: "done"; answer: string | null } | { status: "error"; error: string });

/** One side question at a time per composer; a new one replaces the last, a late answer to an old one is dropped. */
export function useSideQuestion(sessionId: string | null) {
  const [side, setSide] = useState<SideState | null>(null);
  const next = useRef(0);
  useEffect(() => setSide(null), [sessionId]);
  const ask = (question: string) => {
    if (!sessionId) {
      setSide({ id: ++next.current, question, status: "error", error: t.chat.side.needSession });
      return;
    }
    const id = ++next.current;
    setSide({ id, question, status: "loading" });
    call("sessions.sideQuestion", { sessionId, question })
      .then((r) => setSide((s) => (s?.id === id ? { id, question, status: "done", answer: r.answer } : s)))
      .catch((e: unknown) => setSide((s) => (s?.id === id ? { id, question, status: "error", error: errorMessage(e) } : s)));
  };
  return { side, ask, close: () => setSide(null) };
}

/** The answer above the composer: not part of the chat, so it goes away with a click. */
export function SideAnswerCard({ side, onClose, onTake }: { side: SideState; onClose: () => void; onTake: (text: string) => void }) {
  const m = t.chat.side;
  const answer = side.status === "done" ? side.answer : null;
  return (
    <div
      className="mb-2 animate-fade-in rounded-xl border border-border bg-surface shadow-lg shadow-black/20"
      role="region"
      aria-label={m.title}
      aria-busy={side.status === "loading"}
      onContextMenu={contextItems(() =>
        answer
          ? [
              { label: m.copy, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void copyText(answer) },
              { label: m.toComposer, icon: <ArrowDownToLine className="h-3.5 w-3.5" />, onSelect: () => onTake(answer) },
              { label: m.close, icon: <X className="h-3.5 w-3.5" />, onSelect: onClose },
            ]
          : [{ label: m.close, icon: <X className="h-3.5 w-3.5" />, onSelect: onClose }],
      )}
    >
      <div className="flex items-start gap-2 px-4 pt-3">
        <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-small font-medium text-subtle">{m.title}</div>
          <div className="break-words text-body text-muted">{side.question}</div>
        </div>
        <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label={m.close} title={m.close}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="max-h-72 overflow-y-auto px-4 pb-3 pl-10 pt-2 text-body">
        {side.status === "loading" ? (
          <div className="space-y-2" role="status" aria-label={m.loading}>
            <Skeleton className="h-3 w-[85%]" />
            <Skeleton className="h-3 w-[70%]" />
            <Skeleton className="h-3 w-[40%]" />
          </div>
        ) : side.status === "error" ? (
          <p className="text-danger">
            {m.failed}: {side.error}
          </p>
        ) : answer ? (
          <Markdown text={answer} />
        ) : (
          <p className="text-subtle">{m.noAnswer}</p>
        )}
      </div>
      {side.status === "done" && <div className="border-t border-border px-4 py-1.5 pl-10 text-caption text-subtle">{m.hint}</div>}
    </div>
  );
}
