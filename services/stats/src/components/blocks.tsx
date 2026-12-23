import type { CSSProperties } from "react";

// Small building blocks of the statistics.

/** Green dot with a ping ring while `on`; gray and still otherwise. */
export function LiveDot({ on }: { on: boolean }) {
  return <span className={on ? "live-dot live-dot-on" : "live-dot"} aria-hidden />;
}

/** A placeholder bar inside an element of the real text style, so the loaded text takes exactly its place. */
export function Skeleton({ width, style }: { width: string; style?: CSSProperties }) {
  return <span className="skeleton" style={{ width, ...style }} aria-hidden />;
}
