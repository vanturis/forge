import { FileText, ImageIcon, TextCursorInput, X } from "lucide-react";
import type { PendingFile } from "@/stores/drafts";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { contextItems } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import type { PreparingFile } from "./useAttachments";
import { t } from "@/i18n";

const CHIP = "flex items-center gap-2 rounded-lg border border-border bg-surface-3 py-1 pl-1 pr-1.5 text-small";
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
            {f.preview ? (
              <img src={f.preview} alt="" className="h-8 w-8 shrink-0 rounded object-cover" />
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-surface-2 text-muted">{f.isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span>
            )}
            {n > 0 && <span className="shrink-0 font-semibold tabular-nums text-accent">#{n}</span>}
            <span className="max-w-40 truncate">{f.name}</span>
          </>
        );
        return (
          <div
            key={f.id}
            onMouseEnter={n && onHot ? () => onHot(n) : undefined}
            onMouseLeave={n && onHot ? () => onHot(null) : undefined}
            onContextMenu={contextItems(() => [
              ...(n && onMark ? [{ label: t.chat.attachments.insertMark(n), icon: <TextCursorInput className={ICON} />, onSelect: () => onMark(n) }] : []),
              { label: t.chat.attachments.remove(f.name), icon: <X className={ICON} />, onSelect: () => onRemove(f) },
            ])}
            className={cn(CHIP, "transition-colors duration-120", lit && "border-accent bg-accent-soft")}
          >
            {n > 0 && onMark ? (
              <Tooltip side="top" content={<ImageTip file={f} image={n} />}>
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
        return (
          <SkeletonRegion key={p.id} label={t.chat.attachments.loading(p.name)} className={CHIP}>
            <Skeleton className="h-8 w-8 rounded" />
            {n > 0 && <span className="shrink-0 font-semibold tabular-nums text-accent">#{n}</span>}
            <span className="max-w-40 truncate text-muted">{p.name}</span>
            <span className="h-5 w-5" />
          </SkeletonRegion>
        );
      })}
    </div>
  );
}

/** The image in a size one can recognize it by, with its number and what a click does. */
function ImageTip({ file, image }: { file: PendingFile; image: number }) {
  return (
    <span className="flex flex-col gap-1.5 py-0.5">
      {file.preview && <img src={file.preview} alt="" className="max-h-56 max-w-full self-start rounded-sm object-contain" />}
      <span className="break-all">
        <span className="font-semibold text-accent">{t.chat.attachments.image(image)}</span> {file.name}
      </span>
      <span className="text-caption text-muted">{t.chat.attachments.markHint}</span>
    </span>
  );
}
