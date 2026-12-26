import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, ImagePlus, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LargeImage } from "@/components/ui/image-dialog";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { contextItems } from "@/lib/context-menu";
import { imageUrl } from "@/lib/image-url";
import { call, useSettings } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { asReference, copyImage } from "./PreviewShot";
import { t } from "@/i18n";

/** The same box while it loads and after: the messages below must not jump. */
const TILE = "relative h-28 w-40 max-w-full overflow-hidden rounded-lg border bg-surface-2 transition-colors duration-120";
const ICON = "h-3.5 w-3.5";

/** The images of a sent message; null: show their names instead (switched off, or no longer to be found). */
export function useSentImages(sessionId: string, seq: number, count: number) {
  const inline = useSettings().data?.inlineImages ?? true;
  const q = useQuery({
    queryKey: ["sentImages", sessionId, seq],
    queryFn: () => call("sessions.images", { sessionId, seq }),
    enabled: inline && count > 0,
    staleTime: Infinity,
    retry: false,
  });
  if (!inline || !count || q.isError) return null;
  // An image too large for a message went out as a path: then the pictures do not belong to the numbers.
  if (q.data && q.data.length !== count) return null;
  return { images: q.data ?? null };
}

/** The images of a message as pictures with their number; a click shows one large. */
export function SentImages({ names, images, hot, onHot }: { names: readonly string[]; images: Array<{ mediaType: string; base64: string }> | null; hot: number | null; onHot: (image: number | null) => void }) {
  const [large, setLarge] = useState<number | null>(null);
  const open = large === null ? undefined : images?.[large];
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {names.map((name, i) => {
        const img = images?.[i];
        const n = i + 1;
        if (!img)
          return (
            <SkeletonRegion key={i} label={t.chat.attachments.loading(name)} className={cn(TILE, "border-border")}>
              <Skeleton className="h-full w-full rounded-none" />
            </SkeletonRegion>
          );
        return (
          <button
            key={i}
            type="button"
            title={name}
            aria-label={`${t.chat.toolImages.zoomIn}: ${t.chat.attachments.image(n)}, ${name}`}
            className={cn(TILE, "cursor-zoom-in", hot === n ? "border-accent" : "border-border hover:border-border-strong")}
            onMouseEnter={() => onHot(n)}
            onMouseLeave={() => onHot(null)}
            onClick={() => setLarge(i)}
            onContextMenu={contextItems(() => [
              { label: t.chat.toolImages.zoomIn, icon: <Maximize2 className={ICON} />, onSelect: () => setLarge(i) },
              { label: t.chat.toolImages.copy, icon: <Copy className={ICON} />, onSelect: () => void copyImage(img) },
              { label: t.providers.image.useAsReference, icon: <ImagePlus className={ICON} />, onSelect: () => void asReference(img) },
            ])}
          >
            <img src={imageUrl(img)} alt="" decoding="async" className="block h-full w-full object-cover object-top" />
            <ImageNumber n={n} />
          </button>
        );
      })}
      {open && (
        <LargeImage src={imageUrl(open)} name={names[large!]!} onClose={() => setLarge(null)}>
          <Button size="sm" variant="ghost" onClick={() => void copyImage(open)}>
            <Copy className={ICON} /> {t.chat.toolImages.copy}
          </Button>
        </LargeImage>
      )}
    </div>
  );
}

/** The number a text refers to an image by, on the picture itself. */
export function ImageNumber({ n }: { n: number }) {
  return <span className="absolute bottom-1 left-1 rounded-md bg-bg/85 px-1.5 text-caption font-semibold tabular-nums text-accent">#{n}</span>;
}
