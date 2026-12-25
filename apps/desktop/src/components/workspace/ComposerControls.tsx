import { forwardRef, type CSSProperties } from "react";
import { Hammer, ImagePlus, ListTodo, Paperclip, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PixelPick } from "@/components/ui/pixel-pick";
import { DropdownMenu } from "@/components/ui/dropdown";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const ICON = "h-3.5 w-3.5";
const ROUND = "h-8 w-8 rounded-full";

/** Everything that can be put into a message, behind one plus. */
export function AddMenu({ full, onAttach, onImage }: { full: boolean; onAttach: () => void; /** left out while no provider can draw */ onImage?: () => void }) {
  const m = t.chat.composer;
  if (!onImage)
    return (
      <Button size="icon" className={ROUND} onClick={onAttach} disabled={full} aria-label={m.attach} title={m.attachTooltip}>
        <Plus className="h-4 w-4" />
      </Button>
    );
  return (
    <DropdownMenu
      align="start"
      trigger={
        <Button size="icon" className={cn(ROUND, "[&>svg]:transition-transform [&>svg]:duration-200 data-[state=open]:[&>svg]:rotate-45")} aria-label={m.add} title={m.add}>
          <Plus className="h-4 w-4" />
        </Button>
      }
      items={[
        { label: m.attach, icon: <Paperclip className={ICON} />, onSelect: onAttach, disabled: full },
        { label: t.providers.image.composer, icon: <ImagePlus className={ICON} />, onSelect: onImage },
      ]}
    />
  );
}

/** Build or only plan: one switch with both sides visible, the pill slides to the chosen one. */
export const PlanSwitch = forwardRef<HTMLButtonElement, { on: boolean; onToggle: () => void }>(function PlanSwitch({ on, onToggle, ...rest }, ref) {
  const m = t.chat.composer;
  const side = (active: boolean) => cn("relative flex h-7 items-center justify-center gap-1.5 rounded-full px-2.5 transition-colors duration-200", active ? "text-fg [&>svg]:text-accent" : "text-subtle group-hover:text-muted");
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      onClick={onToggle}
      aria-pressed={on}
      aria-label={m.plan}
      className="group relative grid h-8 shrink-0 grid-cols-2 items-center rounded-full bg-surface-2 p-0.5 text-small font-medium"
    >
      <PixelPick pick={on} className={cn("inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full transition-transform duration-300 ease-morph", on && "translate-x-full")} />
      <span className={side(!on)}>
        <Hammer className={ICON} />
        <span className="hidden @2xl/composer:inline">{m.build}</span>
      </span>
      <span className={side(on)}>
        <ListTodo className={ICON} />
        <span className="hidden @2xl/composer:inline">{m.plan}</span>
      </span>
    </button>
  );
});

/** Where the sparks of a sent message fly to. */
const SPARKS = [[-13, -11], [11, -15], [-6, -19], [15, -5]] as const;

/** Round, orange as soon as there is something to send, with an arrow in whole pixels that flies off. */
export function SendButton({ tick, blocked, disabled, label, title, onClick }: { /** counts the messages sent; each one plays the flight */ tick: number; blocked: boolean; disabled: boolean; label: string; title: string; onClick: () => void }) {
  return (
    <Button
      size="icon"
      variant="primary"
      className="relative h-9 w-9 rounded-full shadow-none transition-[background-color,color,transform] duration-200 disabled:bg-surface-3 disabled:text-subtle disabled:opacity-100 aria-disabled:bg-surface-3 aria-disabled:text-subtle"
      onClick={onClick}
      disabled={disabled}
      aria-disabled={blocked || undefined}
      aria-label={label}
      title={title}
    >
      {tick > 0 && (
        <span key={tick} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
          {SPARKS.map(([x, y], i) => (
            <span key={i} className="send-spark absolute h-[3px] w-[3px] bg-accent" style={{ "--dx": `${x * 1.6}px`, "--dy": `${y * 1.6}px` } as CSSProperties} />
          ))}
        </span>
      )}
      <svg key={`a${tick}`} aria-hidden viewBox="0 0 9 9" shapeRendering="crispEdges" className={cn("h-[18px] w-[18px] fill-current", tick > 0 && "animate-send")}>
        <path d="M4 0h1v1h1v1h1v1h1v1h1v1h-2v-1h-1v-1h-1v6h-1v-6h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h1z" />
      </svg>
    </Button>
  );
}

/** The counterpart of SendButton while a turn runs. */
export function StopButton({ stopping, onClick }: { stopping: boolean; onClick: () => void }) {
  return (
    <Button size="icon" className="h-9 w-9 rounded-full bg-fg text-bg hover:bg-fg/85" onClick={onClick} aria-label={t.chat.composer.stop} title={t.chat.composer.stop} disabled={stopping}>
      <span aria-hidden className="h-2.5 w-2.5 bg-current" />
    </Button>
  );
}
