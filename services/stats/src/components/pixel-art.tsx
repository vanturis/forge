import type { Locale } from "@/lib/i18n";

/** Small signs of the top bar in whole pixels, two of the screen for one of the drawing. */
function PixelArt({ rows, colors, className }: { rows: readonly string[]; colors: Record<string, string>; className?: string }) {
  const width = rows[0]!.length;
  return (
    <svg className={className} viewBox={`0 0 ${width} ${rows.length}`} width={width * 2} height={rows.length * 2} shapeRendering="crispEdges" aria-hidden>
      {rows.flatMap((row, y) =>
        // neighbours of one colour in one piece, or fine lines show between them
        [...row.matchAll(/(.)\1*/g)].map((m) => colors[m[1]!] && <rect key={`${m.index}-${y}`} x={m.index} y={y} width={m[0].length} height={1} fill={colors[m[1]!]} />),
      )}
    </svg>
  );
}

const FLAGS: Record<Locale, readonly string[]> = {
  en: [".RBBBBWRWBBBBR.", "WWRBBBWRWBBBRWW", "BWWRBBWRWBBRWWB", "BBBWWBWRWBWWBBB", "WWWWWWWRWWWWWWW", "RRRRRRRRRRRRRRR", "WWWWWWWRWWWWWWW", "BBBWWBWRWBWWBBB", "BWWRBBWRWBBRWWB", "WWRBBBWRWBBBRWW", ".RBBBBWRWBBBBR."],
  de: [".KKKKKKKKKKKKK.", "KKKKKKKKKKKKKKK", "KKKKKKKKKKKKKKK", "KKKKKKKKKKKKKKK", "RRRRRRRRRRRRRRR", "RRRRRRRRRRRRRRR", "RRRRRRRRRRRRRRR", "GGGGGGGGGGGGGGG", "GGGGGGGGGGGGGGG", "GGGGGGGGGGGGGGG", ".GGGGGGGGGGGGG."],
};
const FLAG_COLORS = { R: "#d8273a", W: "#f4f1ea", B: "#22408f", K: "#060607", G: "#f7c531" };

export function Flag({ locale }: { locale: Locale }) {
  return <PixelArt rows={FLAGS[locale]} colors={FLAG_COLORS} />;
}

const HEART = [".aa...aa.", "alaa.aaaa", "laaaaaaaa", "aaaaaaaaa", "aaaaaaaad", ".aaaaaad.", "..aaaad..", "...aad...", "....d...."];

export function PixelHeart() {
  return <PixelArt className="pixel-heart" rows={HEART} colors={{ a: "#f0605a", l: "#ffb3ad", d: "#b93a3a" }} />;
}
