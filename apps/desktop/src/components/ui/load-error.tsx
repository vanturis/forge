import { useEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { t } from "@/i18n";

/**
 * Something could not be loaded: said as a notification at the bottom right with a way to try again, not as a red
 * box in the page (owner's wish). Only where the content is missing a quiet line holds its place; `instead`: it
 * stands in place of the content, so the line shows even when older data is still there. ErrorBanner stays for
 * states that belong to what is shown (a merge conflict, a failed sign-in, an error in a form).
 */
export function LoadError({ query, title = t.ui.loadFailed, instead = false, className }: { query: { error: unknown; data?: unknown; refetch?: () => unknown }; title?: string; instead?: boolean; className?: string }) {
  const { error, refetch } = query;
  // Only a new error is news, not a new function to load again.
  const again = useRef(refetch);
  useEffect(() => {
    again.current = refetch;
  });
  useEffect(() => {
    if (error) toast.loadFailed(title, errorMessage(error), again.current && (() => void again.current?.()));
  }, [error, title]);
  if (!instead && query.data !== undefined) return null;
  return (
    <div className={cn("flex items-center gap-3 py-2 text-small text-muted", className)}>
      {t.ui.notLoaded}
      {refetch && (
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-sm font-medium text-fg hover:underline"
          onClick={() => {
            toast.retrying(title);
            void refetch();
          }}
        >
          <RotateCcw className="h-3 w-3" /> {t.ui.loadAgain}
        </button>
      )}
    </div>
  );
}
