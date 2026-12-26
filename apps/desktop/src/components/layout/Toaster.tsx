import { useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { AlertTriangle, CheckCircle2, CircleStop, Copy, Info, ListX, X, XCircle, type LucideIcon } from "lucide-react";
import { useToasts, type Toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { contextItems, copyText } from "@/lib/context-menu";
import { sparks } from "@/lib/pixel-burst";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const m = t.layout.toaster;

const TONES: Record<Toast["tone"], { icon: LucideIcon; text: string; color: string }> = {
  success: { icon: CheckCircle2, text: "text-success", color: "var(--color-success)" },
  error: { icon: XCircle, text: "text-danger", color: "var(--color-danger)" },
  warning: { icon: AlertTriangle, text: "text-warning", color: "var(--color-warning)" },
  stopped: { icon: CircleStop, text: "text-accent", color: "var(--color-accent)" },
  info: { icon: Info, text: "text-muted", color: "var(--color-subtle)" },
};

/** Squares of the fuse; it burns down one after the other. */
const SQUARES = 88;
const GLIDE_MS = 240;

/** What is still open slides to its new place when a message comes or goes. */
function useGlide(box: RefObject<HTMLDivElement | null>, toasts: Toast[]) {
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const next = new Map<string, number>();
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    for (const child of el.children as HTMLCollectionOf<HTMLElement>) {
      const id = child.dataset.toast!;
      // The stack stands on its lower edge, so that is what places are measured from.
      const place = el.offsetHeight - child.offsetTop - child.offsetHeight;
      const moved = place - (places.current.get(id) ?? place);
      if (moved && !still) child.animate?.([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: GLIDE_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      next.set(id, place);
    }
    places.current = next;
  }, [box, toasts]);
}

/** How long the message stays: a fuse that burns down in squares and stops while the pointer is on the message. */
function Fuse({ fuse }: { fuse: NonNullable<Toast["fuse"]> }) {
  const style: CSSProperties & Record<"--fuse-ms", string> = {
    transform: `translateX(${(fuse.from - 1) * 100}%)`,
    "--fuse-ms": `${fuse.ms}ms`,
    ...(fuse.paused ? { animationName: "none" } : { animationDuration: `${fuse.ms}ms`, animationTimingFunction: `steps(${Math.max(1, Math.round(fuse.from * SQUARES))})` }),
  };
  return (
    <span aria-hidden data-paused={fuse.paused || undefined} className="toast-fuse">
      <span
        key={fuse.run}
        style={style}
      />
    </span>
  );
}

function Message({ toast: x }: { toast: Toast }) {
  const { dismiss, pause, resume } = useToasts.getState();
  const mark = useRef<HTMLSpanElement>(null);
  const tone = TONES[x.tone];
  // Something finished for good: sparks fly from the mark once it stands in its place.
  useEffect(() => {
    if (!x.celebrate) return;
    const timer = setTimeout(() => sparks(mark.current), 200);
    return () => clearTimeout(timer);
  }, [x.celebrate]);
  return (
    <div
      role={x.tone === "error" ? "alert" : "status"}
      onPointerEnter={() => pause(x.id)}
      onPointerLeave={() => resume(x.id)}
      onContextMenu={contextItems(() => [
        { label: m.copy, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText([x.title, x.body].filter(Boolean).join("\n")) },
        { label: m.close, icon: <X className="h-3.5 w-3.5" />, onSelect: () => dismiss(x.id) },
        { label: m.closeAll, icon: <ListX className="h-3.5 w-3.5" />, onSelect: () => useToasts.getState().toasts.forEach((o) => dismiss(o.id)) },
      ])}
      style={{ "--frame": tone.color } as CSSProperties}
      className={cn("toast pixel-frame relative flex items-start gap-3 px-3.5 pb-5 pt-3.5", x.leaving ? "pointer-events-none animate-toast-out" : "pointer-events-auto animate-toast-in")}
    >
      <span ref={mark} className={cn("pixel-corners-sm grid h-7 w-7 shrink-0 place-items-center bg-[color-mix(in_srgb,var(--frame)_18%,transparent)]", tone.text)}>
        <tone.icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="text-body font-semibold leading-5">{x.title}</div>
        {x.body && <div className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words text-small text-muted">{x.body}</div>}
        {x.action && (
          <Button
            size="sm"
            className="mt-2.5"
            onClick={() => {
              x.action!.onClick();
              dismiss(x.id);
            }}
          >
            {x.action.label}
          </Button>
        )}
      </div>
      <Button size="icon-sm" variant="ghost" className="-mr-1" onClick={() => dismiss(x.id)} aria-label={m.close}>
        <X className="h-3.5 w-3.5" />
      </Button>
      {x.fuse && <Fuse fuse={x.fuse} />}
    </div>
  );
}

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const box = useRef<HTMLDivElement>(null);
  useGlide(box, toasts);
  return (
    <div ref={box} className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-96 max-w-[90vw] flex-col gap-2.5" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} data-toast={x.id}>
          <Message toast={x} />
        </div>
      ))}
    </div>
  );
}
