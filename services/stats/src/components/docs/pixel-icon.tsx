import type { DocSlug } from "@/content/docs";

/** Small drawings in the pixels of the smithy; a is the accent colour, l light, d dark. */
const ICONS: Partial<Record<DocSlug, readonly string[]>> = {
  installation: ["....aa....", "....aa....", "....aa....", ".a..aa..a.", ".aaaaaaaa.", "..aaaaaa..", "....aa....", "l........l", "l........l", "llllllllll"],
  "first-session": ["..lllllll.", "..lllllll.", "..dddddll.", ".....a....", ".....a....", "....aa....", "....a.....", "...aa.....", "...a......", "..aa......"],
  permissions: [".llllllll.", ".laaaaaal.", ".laaaaaal.", ".laallaal.", ".laallaal.", ".laaaaaal.", "..laaaal..", "..laaaal..", "...laal...", "....ll...."],
  agents: ["ll......aa", "ll......aa", ".d......d.", ".d.....dd.", ".d...ddd..", ".d.ddd....", ".ddd......", ".d........", "ll........", "ll........"],
  remote: ["..llllll..", "..l....l..", "..l.aa.l..", "..l.aa.l..", "..laaaal..", "..l.aa.l..", "..l....l..", "..l....l..", "..l.ll.l..", "..llllll.."],
  troubleshooting: ["......ll..", ".....l...l", ".....l..ll", ".....lllll", "....aallll", "...aaa.ll.", "..aaa.....", ".aaa......", "aaa.......", "aa........"],
};
const COLORS: Record<string, string> = { a: "var(--color-accent)", l: "var(--color-fg)", d: "var(--color-subtle)" };

/** Its pixels fall into place one after the other when the pointer comes near (docs.css). */
export function PixelIcon({ slug }: { slug: DocSlug }) {
  return (
    <svg className="pixel-icon" viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden>
      {ICONS[slug]?.flatMap((row, y) => [...row].map((c, x) => COLORS[c] && <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={COLORS[c]} style={{ animationDelay: `${((x * 7 + y * 3) % 10) * 28}ms` }} />))}
    </svg>
  );
}
