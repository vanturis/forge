import { cn } from "@/lib/utils";
import { projectTileColor } from "./ProjectIcon";

const COLS = 64;
const ROWS = 7;
/** Opacity of the three shades. */
const SHADES = [0.14, 0.32, 0.62];

/** One path per shade: the same project always gets the same picture. */
function pattern(id: string): string[] {
  let seed = 7;
  for (let i = 0; i < id.length; i++) seed = (Math.imul(seed, 31) + id.charCodeAt(i)) >>> 0;
  const next = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return seed / 2 ** 32;
  };
  const paths = SHADES.map(() => "");
  // A skyline of columns that burn down from the top, higher ones brighter at their start.
  let height = 3;
  for (let x = 0; x < COLS; x++) {
    height = Math.min(ROWS, Math.max(1, height + Math.round(next() * 4 - 2)));
    for (let y = 0; y < height; y++) {
      const fade = 1 - y / height;
      if (next() > 0.35 + fade * 0.6) continue;
      const shade = Math.min(2, Math.floor((fade * 0.7 + next() * 0.45) * 2.6));
      paths[shade] += `M${x} ${y}h1v1h-1z`;
    }
  }
  return paths;
}

/** Pixel art on top of a project's card in the color of its tile, drawn from its id. Decoration only. */
export function ProjectPixels({ id, className }: { id: string; className?: string }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${COLS} ${ROWS}`} preserveAspectRatio="xMidYMin slice" shapeRendering="crispEdges" className={cn("block w-full fill-current", projectTileColor(id).split(" ").at(-1), className)}>
      {pattern(id).map((d, i) => (
        <path key={i} d={d} opacity={SHADES[i]} />
      ))}
    </svg>
  );
}
