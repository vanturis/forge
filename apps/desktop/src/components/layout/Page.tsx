import type { ReactNode } from "react";
import { AlwaysOnTopButton } from "./AlwaysOnTopButton";
import { SyncButton } from "./SyncButton";
import { PhoneButton } from "./PhoneButton";
import type { Room } from "@scenes/rooms-scene";
import { PixelScene } from "@/components/ui/pixel-scene";
import { hasTitleBar, windowDrag } from "@/lib/title-bar";
import { cn } from "@/lib/utils";

/** Thin vertical line between groups of header controls. */
export function HeaderDivider() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />;
}

/**
 * Sync, pin and phone at the right end of a header. Where FORGE draws its own title bar (Windows) they
 * sit there instead and the header keeps the room.
 */
export function AppButtons({ divider = false }: { divider?: boolean }) {
  if (hasTitleBar) return null;
  return (
    <>
      {divider && <HeaderDivider />}
      <SyncButton />
      <AlwaysOnTopButton />
      <PhoneButton />
    </>
  );
}

/** On a very wide window a page keeps to a centred column: lists and forms do not run across the whole screen. */
const PAGE_COLUMN = "mx-auto w-full max-w-[1500px]";

export function Page({ title, subtitle, actions, room, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; /** a pixel picture as the head of the page, as on the website. Title and actions stand in its dark left part, never on the picture; a small window shows the page without it */ room?: Room; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header {...windowDrag} className={cn("relative isolate shrink-0 select-none px-7 pb-3 pt-5", room && "roomy:h-42")}>
        {room && <PixelScene name={room} className="absolute inset-0 -z-10 hidden animate-fade-in mask-[linear-gradient(90deg,transparent_53%,#000_70%)] roomy:block" />}
        <div className={cn("flex min-h-10 animate-fade-in items-center justify-between gap-4", room && "roomy:h-full roomy:flex-col roomy:items-start", PAGE_COLUMN)}>
          <div className="min-w-0">
            <h1 className="text-display font-semibold leading-tight tracking-tight">{title}</h1>
            {subtitle && <div className="mt-0.5 text-body text-muted">{subtitle}</div>}
          </div>
          {/* Not part of the drag area: a page's actions may hold controls Tauri does not recognize as such. */}
          <div data-tauri-drag-region="false" className="flex shrink-0 items-center gap-2">
            {actions}
            <AppButtons divider={!!actions} />
          </div>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6 pt-3">
        {/* What the page holds comes in one piece after the other (stagger in styles.css). */}
        <div className={cn("stagger", PAGE_COLUMN)}>{children}</div>
      </div>
    </div>
  );
}
