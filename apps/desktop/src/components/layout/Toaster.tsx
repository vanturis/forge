import { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, CircleStop, Info, X, XCircle } from "lucide-react";
import { useToasts } from "@/stores/toast";
import { sparks } from "@/lib/pixel-burst";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/** The mark of something finished for good; sparks fly from it once it stands in its place. */
function Sparking() {
  const mark = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => sparks(mark.current), 140);
    return () => clearTimeout(timer);
  }, []);
  return <CheckCircle2 ref={mark} className="mt-0.5 h-4 w-4 shrink-0 text-success" />;
}

export function Toaster() {
  const { toasts, dismiss, pause, resume } = useToasts();
  const closeLabel = t.layout.toaster.close;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-96 max-w-[90vw] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          onPointerEnter={() => pause(t.id)}
          onPointerLeave={() => resume(t.id)}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface-2 px-4 py-3 shadow-xl",
            t.leaving ? "pointer-events-none animate-toast-out" : "animate-slide-up-in",
            t.tone === "error" ? "border-danger/40" : t.tone === "success" ? "border-success/40" : t.tone === "warning" ? "border-warning/50" : t.tone === "stopped" ? "border-accent/50" : "border-border",
          )}
        >
          {t.tone === "success" && (t.celebrate ? <Sparking /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />)}
          {t.tone === "error" && <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
          {t.tone === "warning" && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />}
          {t.tone === "stopped" && <CircleStop className="mt-0.5 h-4 w-4 shrink-0 text-accent" />}
          {t.tone === "info" && <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />}
          <div className="min-w-0 flex-1">
            <div className="text-body font-semibold">{t.title}</div>
            {t.body && <div className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words text-small text-muted">{t.body}</div>}
            {t.action && (
              <button
                className="mt-1.5 rounded text-small font-medium text-accent hover:underline"
                onClick={() => {
                  t.action!.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
          <button className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-subtle transition-colors duration-120 hover:bg-surface-3 hover:text-fg" onClick={() => dismiss(t.id)} aria-label={closeLabel}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
