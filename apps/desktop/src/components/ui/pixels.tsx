import { cn } from "@/lib/utils";

/** Order in which the squares of the fire light up. */
const FIRE = [2, 5, 1, 4, 0, 3, 6, 2, 5];

/** A small fire of nine pixels: something is being worked on. */
export function PixelFire({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid h-4 w-4 shrink-0 grid-cols-3 place-content-center gap-px", className)}>
      {FIRE.map((step, i) => (
        <span key={i} className="pixel-fire h-1 w-1 bg-accent" style={{ animationDelay: `${step * -0.17}s` }} />
      ))}
    </span>
  );
}
