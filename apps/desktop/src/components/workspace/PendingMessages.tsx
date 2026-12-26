import { FileText } from "lucide-react";
import { findImageMarks } from "@forge/protocol";
import type { PendingMessage } from "@/stores/pending-messages";
import { cn } from "@/lib/utils";
import { ChatRow } from "./ChatRow";
import { UserAvatar } from "./UserMessage";
import { withMentions } from "./project-mentions";
import { SentImageMark } from "./image-marks";
import { t } from "@/i18n";

/** Messages on their way to Claude: they look like sent ones, a little dimmer, until the real one arrives. */
export function PendingMessages({ items, focus = false }: { items: PendingMessage[]; /** as bubbles on the right, like the prompts of the focus view */ focus?: boolean }) {
  return (
    <div className={cn("flex w-full flex-col gap-3 pl-6 pr-9 pt-8", focus && "px-6")}>
      {items.map((m) => (
        <div key={m.id} className={cn("animate-slide-up-in opacity-70", focus ? "focus-bubble" : "-mx-3 rounded-md bg-surface-2 px-3 py-2.5")} aria-busy>
          <ChatRow bare={focus} className="text-ui leading-[1.65]" marker={<UserAvatar />}>
            <div className="flex min-w-0 items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="whitespace-pre-wrap break-words">{withMentions(m.text, findImageMarks(m.text, m.files.length), (label, mark) => <SentImageMark label={label} mark={mark} />)}</div>
                {m.files.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-caption leading-normal">
                    {m.files.map((f, i) => (
                      <span key={i} className="flex items-center gap-1 rounded-sm border border-border bg-surface px-1.5 py-0.5 text-muted">
                        <FileText className="h-3 w-3" />
                        {f}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <span className="ml-auto flex h-[1lh] shrink-0 items-center text-caption text-subtle">
                <span className="animate-soft-pulse">{t.chat.pending.sending}</span>
              </span>
            </div>
          </ChatRow>
        </div>
      ))}
    </div>
  );
}
