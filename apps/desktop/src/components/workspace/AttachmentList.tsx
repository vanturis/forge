import { useState } from "react";
import { FileText, ImageIcon, Maximize2, TextCursorInput, X } from "lucide-react";
import type { PendingFile } from "@/stores/drafts";
import { Button } from "@/components/ui/button";
import { LargeImage } from "@/components/ui/image-dialog";
import { Tooltip } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { contextItems } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import { ImageNumber } from "./SentImages";
import type { PreparingFile } from "./useAttachments";
import { t } from "@/i18n";

const CHIP = "flex items-center gap-2 rounded-lg border border-border bg-surface-3 py-1 pl-1 pr-1.5 text-small";
/** An image: large enough to tell which one it is. */
const TILE = "relative h-20 w-28 shrink-0 overflow-hidden rounded-lg border bg-surface-2 transition-colors duration-120";
const ICON = "h-3.5 w-3.5";
const NONE: readonly string[] = [];

interface AttachmentListProps {
  files: PendingFile[];
  preparing?: PreparingFile[];
  onRemove: (f: PendingFile) => void;
  /** ids of the images in the order of their numbers */
  images?: readonly string[];
  /** number of the image pointed at, here or in the text */
  hot?: number | null;
  onHot?: (image: number | null) => void;
  /** puts the image's mark into the text once more */
  onMark?: (image: number) => void;
}

/** Attachments waiting in the composer, each with a preview and a remove button, images with their number; pasted files still uploading as placeholders. */
export function AttachmentList({ files, preparing = [], onRemove, images = NONE, hot = null, onHot, onMark }: AttachmentListProps) {
  const [large, setLarge] = useState<PendingFile | null>(null);
  if (!files.length && !preparing.length) return null;
  const numberOf = (id: string) => images.indexOf(id) + 1;
  return (
    <div className="flex flex-wrap gap-2 px-3 pt-3">
      {files.map((f) => {
        const n = numberOf(f.id);
        const lit = n > 0 && hot === n;
        const path = f.attachment.kind === "path" ? f.attachment.path : f.name;
        const label = (
          <>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-surface-2 text-muted">{f.isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span>
            {n > 0 && <span className="shrink-0 font-semibold tabular-nums text-accent">#{n}</span>}
            <span className="max-w-40 truncate">{f.name}</span>
          </>
        );
        const remove = t.chat.attachments.remove(f.name);
        const menu = contextItems(() => [
          ...(n && onMark ? [{ label: t.chat.attachments.insertMark(n), icon: <TextCursorInput className={ICON} />, onSelect: () => onMark(n) }] : []),
          ...(f.preview ? [{ label: t.chat.toolImages.zoomIn, icon: <Maximize2 className={ICON} />, onSelect: () => setLarge(f) }] : []),
          { label: remove, icon: <X className={ICON} />, onSelect: () => onRemove(f) },
        ]);
        if (f.preview)
          return (
            <div
              key={f.id}
              onMouseEnter={n && onHot ? () => onHot(n) : undefined}
              onMouseLeave={n && onHot ? () => onHot(null) : undefined}
              onContextMenu={menu}
              className={cn(TILE, "group/tile animate-pop-in", lit ? "border-accent" : "border-border")}
            >
              <Tooltip side="top" content={<ImageTip file={f} image={n} mark={!!onMark} />}>
                <button type="button" onClick={() => (n > 0 && onMark ? onMark(n) : setLarge(f))} aria-label={n > 0 && onMark ? `${t.chat.attachments.insertMark(n)}: ${f.name}` : `${t.chat.toolImages.zoomIn}: ${f.name}`} className="block h-full w-full">
                  <img src={f.preview} alt="" className="h-full w-full object-cover object-top" />
                  {n > 0 && <ImageNumber n={n} />}
                </button>
              </Tooltip>
              <button type="button" aria-label={remove} title={remove} onClick={() => onRemove(f)} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-bg/85 text-muted transition-colors hover:text-fg">
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        return (
          <div
            key={f.id}
            onMouseEnter={n && onHot ? () => onHot(n) : undefined}
            onMouseLeave={n && onHot ? () => onHot(null) : undefined}
            onContextMenu={menu}
            className={cn(CHIP, "transition-colors duration-120", lit && "border-accent bg-accent-soft")}
          >
            {n > 0 && onMark ? (
              <Tooltip side="top" content={<ImageTip file={f} image={n} mark />}>
                <button type="button" onClick={() => onMark(n)} aria-label={`${t.chat.attachments.insertMark(n)}: ${f.name}`} className="flex min-w-0 items-center gap-2 rounded-md text-left">
                  {label}
                </button>
              </Tooltip>
            ) : (
              <span className="flex min-w-0 items-center gap-2" title={path}>
                {label}
              </span>
            )}
            <Button size="icon-sm" variant="ghost" className="h-5 w-5" aria-label={t.chat.attachments.remove(f.name)} onClick={() => onRemove(f)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      })}
      {preparing.map((p) => {
        const n = numberOf(p.id);
        if (n > 0)
          return (
            <SkeletonRegion key={p.id} label={t.chat.attachments.loading(p.name)} className={cn(TILE, "border-border")}>
              <Skeleton className="h-full w-full rounded-none" />
              <ImageNumber n={n} />
            </SkeletonRegion>
          );
        return (
          <SkeletonRegion key={p.id} label={t.chat.attachments.loading(p.name)} className={CHIP}>
            <Skeleton className="h-8 w-8 rounded" />
            <span className="max-w-40 truncate text-muted">{p.name}</span>
            <span className="h-5 w-5" />
          </SkeletonRegion>
        );
      })}
      {large?.preview && <LargeImage src={large.preview} name={large.name} onClose={() => setLarge(null)} />}
    </div>
  );
}

/** The image in a size one can recognize it by, with its number and what a click does. */
function ImageTip({ file, image, mark }: { file: PendingFile; image: number; mark: boolean }) {
  return (
    <span className="flex flex-col gap-1.5 py-0.5">
      {file.preview && <img src={file.preview} alt="" className="max-h-56 max-w-full self-start rounded-sm object-contain" />}
      <span className="break-all">
        {image > 0 && <span className="font-semibold text-accent">{t.chat.attachments.image(image)}</span>} {file.name}
      </span>
      {mark && image > 0 && <span className="text-caption text-muted">{t.chat.attachments.markHint}</span>}
    </span>
  );
}
