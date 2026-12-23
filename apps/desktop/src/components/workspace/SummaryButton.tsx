import { writerName } from "@/lib/agents";
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { NotebookText } from "lucide-react";
import { call } from "@/lib/queries";
import { modelLabel } from "@/lib/models";
import { errorMessage } from "@/lib/rpc";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorBanner } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Markdown } from "./Markdown";
import { t } from "@/i18n";

/** "Where was I?": a Claude-written summary built only from the recorded session. */
export function SummaryButton({ sessionId, title, size = "sm", className }: { sessionId: string; title: string | null; size?: "sm" | "icon-sm" | "icon"; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={size} variant="ghost" className={className} title={t.chat.summary.tooltip} aria-label={t.chat.summary.label} onClick={() => setOpen(true)}>
        <NotebookText className="h-3.5 w-3.5" />
        {size === "sm" && t.chat.summary.button}
      </Button>
      <SummaryDialog sessionId={sessionId} title={title} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** The summary itself; asked for when the dialog opens first, kept while its owner stays mounted. */
export function SummaryDialog({ sessionId, title, open, onOpenChange }: { sessionId: string; title: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const m = useMutation({ mutationFn: () => call("sessions.summarize", { sessionId }) });
  const { mutate, isIdle } = m;
  useEffect(() => {
    if (open && isIdle) mutate();
  }, [open, isIdle, mutate]);
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange} title={t.chat.summary.title} description={title ?? undefined}>
        {m.isPending && (
          <>
            <SkeletonRegion label={t.chat.summary.loading} className="flex flex-col gap-4 py-1">
              <Skeleton className="h-3.5 w-40" />
              {[[92, 85, 88, 45], [80, 90, 35]].map((paragraph, p) => (
                <div key={p} className="flex flex-col gap-2">
                  {paragraph.map((w, i) => (
                    <Skeleton key={i} className="h-3 rounded-sm" style={{ width: `${w}%` }} />
                  ))}
                </div>
              ))}
            </SkeletonRegion>
            <p className="mt-3 text-caption text-subtle">{t.chat.summary.working}</p>
          </>
        )}
        {m.isError && <ErrorBanner>{errorMessage(m.error)}</ErrorBanner>}
        {m.data && (
          <>
            <Markdown text={m.data.summary} />
            <p className="mt-3 text-caption text-subtle">{t.chat.summary.footer(writerName(m.data.model, modelLabel))}</p>
          </>
        )}
      </Dialog>
    </>
  );
}
