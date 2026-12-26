import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, ImageIcon, ImagePlus, Maximize2, Minimize2 } from "lucide-react";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { call, useSettings } from "@/lib/queries";
import { contextItems } from "@/lib/context-menu";
import { useNearView } from "@/lib/near-view";
import { imageBlob, imageUrl } from "@/lib/image-url";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { useImageDialog } from "@/stores/image-dialog";
import { cardKey, useCardState } from "@/stores/card-state";
import { pastedName, uploadPasted } from "./useAttachments";
import { t } from "@/i18n";

interface ToolCall {
  sessionId: string;
  toolUseId: string;
  /** the Agent call of the subagent that made the call; its images are in the subagent's transcript */
  agentToolUseId: string | null;
}

/** Shown while the images load, before their size is known: a wide picture. */
const DEFAULT_RATIO = "16 / 10";

function useToolImages({ sessionId, toolUseId, agentToolUseId }: ToolCall, enabled = true) {
  return useQuery({
    queryKey: ["toolImages", sessionId, toolUseId],
    queryFn: () => call("sessions.toolImages", { sessionId, toolUseId, agentToolUseId }),
    enabled,
    staleTime: Infinity,
    // The result reaches the transcript a moment after the event.
    retry: 4,
    retryDelay: 1_000,
  });
}

/** Copies an image to the clipboard as PNG (the clipboard of the WebView takes no other type). */
export async function copyImage(img: { mediaType: string; base64: string }) {
  try {
    const blob = imageBlob(img);
    const png =
      img.mediaType === "image/png"
        ? blob
        : await new Promise<Blob>((resolve, reject) => {
            const el = new Image();
            el.onload = () => {
              const c = document.createElement("canvas");
              c.width = el.naturalWidth;
              c.height = el.naturalHeight;
              c.getContext("2d")!.drawImage(el, 0, 0);
              c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png");
            };
            el.onerror = () => reject(new Error("decode"));
            el.src = imageUrl(img);
          });
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast.success(t.chat.toolImages.copied);
  } catch (e) {
    toast.error(t.chat.toolImages.notCopied, errorMessage(e));
  }
}

/** Opens the image dialog with this image to build on. */
export async function asReference(img: { mediaType: string; base64: string }) {
  try {
    const blob = imageBlob(img);
    const up = await uploadPasted(new File([blob], "", { type: img.mediaType }), pastedName(new File([], "", { type: img.mediaType }), "reference"));
    if (up.attachment.kind === "path") useImageDialog.getState().show({ references: [{ ref: { kind: "upload", path: up.attachment.path }, name: up.name }] });
  } catch (e) {
    toast.error(t.chat.attachments.notAdded, errorMessage(e));
  }
}

/**
 * The images of a tool result (Read of a PNG, a screenshot), read back from the Claude Code transcript:
 * the chat event only keeps the text. Shown right away, or behind a button when inline images are off.
 * `thumb`: a small tile of fixed size until it is enlarged, for several side by side.
 * `size` (preview screenshots) gives the placeholder its final shape; parts of one full page stack into one picture.
 */
export function ToolImages({ call: tc, size, alt, thumb = false }: { call: ToolCall; size?: { width: number; height: number }; alt?: string; thumb?: boolean }) {
  const inline = useSettings().data?.inlineImages ?? true;
  const [asked, setAsked] = useState(false);
  const show = inline || asked;
  const [wide, setWide] = useCardState(cardKey(tc.sessionId, `img${tc.toolUseId}`, "wide"), false);
  // Rows are also built out of sight to measure them; their pictures wait until somebody comes near.
  const { ref, near } = useNearView<HTMLDivElement>();
  const q = useToolImages(tc, show && near);
  const images = q.data ?? [];
  const tile = thumb && !wide;
  const box = cn("overflow-hidden rounded-md border border-border", tile ? "h-36 w-56 max-w-full" : "w-full", !thumb && "mt-2", !tile && (wide ? "max-w-none" : "max-w-md"));
  const ratio = tile ? undefined : { aspectRatio: size ? `${size.width} / ${size.height}` : DEFAULT_RATIO };
  /** One picture of unknown size stays in the box it was loading in: the rows around it must not move. */
  const boxed = !tile && !wide && !size && images.length === 1;
  const label = alt ?? t.chat.toolImages.alt;

  if (!show)
    return (
      <button type="button" className="mt-1 flex items-center gap-1.5 text-small text-accent hover:underline" onClick={() => setAsked(true)}>
        <ImageIcon className="h-3.5 w-3.5" /> {t.chat.toolImages.show}
      </button>
    );
  if (q.isPending)
    return (
      <div ref={ref}>
        <SkeletonRegion label={t.chat.toolImages.loading} className={box} style={ratio}>
          <Skeleton className="h-full w-full rounded-none" />
        </SkeletonRegion>
      </div>
    );
  if (!images.length) return <p className="mt-1.5 text-small text-subtle">{t.chat.toolImages.notFound}</p>;
  return (
    <button
      type="button"
      style={boxed ? ratio : undefined}
      className={cn(box, "relative z-10 flex cursor-zoom-in flex-col bg-surface-2", wide && "cursor-zoom-out")}
      onClick={() => setWide(!wide)}
      title={wide ? t.chat.toolImages.zoomOut : t.chat.toolImages.zoomIn}
      onContextMenu={contextItems(() => [
        { label: wide ? t.chat.toolImages.zoomOut : t.chat.toolImages.zoomIn, icon: wide ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />, onSelect: () => setWide(!wide) },
        ...images.map((img, i) => ({
          label: images.length > 1 ? t.chat.toolImages.copyPart(i + 1, images.length) : t.chat.toolImages.copy,
          icon: <Copy className="h-3.5 w-3.5" />,
          onSelect: () => void copyImage(img),
        })),
        ...(images.length === 1 ? [{ label: t.providers.image.useAsReference, icon: <ImagePlus className="h-3.5 w-3.5" />, onSelect: () => void asReference(images[0]!) }] : []),
      ])}
    >
      {(tile ? images.slice(0, 1) : images).map((img, i) => (
        <img
          key={i}
          src={imageUrl(img)}
          decoding="async"
          alt={images.length > 1 ? t.chat.toolImages.altPart(label, i + 1, images.length) : label}
          className={tile ? "block h-full w-full object-cover object-top" : boxed ? "block h-full w-full object-contain" : cn("block h-auto w-full object-contain", !wide && !size && "max-h-96")}
          style={i === 0 && size ? ratio : undefined}
        />
      ))}
    </button>
  );
}

/** The screenshot of a preview tool; its size is known from the result text. */
export function PreviewShot({ call: tc, size }: { call: ToolCall; size: { width: number; height: number } }) {
  return <ToolImages call={tc} size={size} alt={t.chat.previewShot.alt} />;
}
