import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, ImageOff, Maximize2, Paperclip, Wand2, X } from "lucide-react";
import type { GeneratedImage } from "@forge/protocol";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { MenuItem } from "@/components/ui/dropdown";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { copyImage } from "@/components/workspace/PreviewShot";
import { uploadPasted } from "@/components/workspace/useAttachments";
import { contextItems } from "@/lib/context-menu";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { useDrafts } from "@/stores/drafts";
import { useImageDialog, type ReferenceItem } from "@/stores/image-dialog";
import { toast } from "@/stores/toast";
import { ProviderLogo } from "./ProviderLogo";
import { t } from "@/i18n";

const ti = t.providers.image;
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** A short file name from the description: "Ein Hero-Bild mit Amboss" becomes "ein-hero-bild-mit-amboss". */
export function imageName(prompt: string): string {
  const slug = prompt
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 40 ? slug.slice(0, 40).replace(/-[^-]*$/, "") : slug || "image";
}

export const imageReference = (image: GeneratedImage): ReferenceItem => ({ ref: { kind: "image", imageId: image.id }, name: imageName(image.prompt) });

export function useProviderImage(imageId: string) {
  return useQuery({ queryKey: keys.providerImage(imageId), queryFn: () => call("images.read", { imageId }), staleTime: Infinity, retry: 1 });
}

/** Attaches the image to the message being written in this composer. */
export async function imageToChat(image: GeneratedImage, draftKey: string) {
  try {
    const { mediaType, base64 } = await call("images.read", { imageId: image.id });
    const blob = await fetch(`data:${mediaType};base64,${base64}`).then((r) => r.blob());
    const name = `${imageName(image.prompt)}.${EXT[mediaType] ?? "png"}`;
    const file = await uploadPasted(new File([blob], name, { type: mediaType }), name);
    useDrafts.getState().updateFiles(draftKey, (cur) => [...cur, file]);
    toast.success(ti.inChat);
  } catch (e) {
    toast.error(t.chat.attachments.notAdded, errorMessage(e));
  }
}

/** An image a provider made, from FORGE's data folder; the placeholder has its final shape. A click shows it large. */
export function ProviderImage({ image, className, draftKey, projectId, onClick }: { image: GeneratedImage; className?: string; draftKey?: string | null; projectId?: string | null; onClick?: () => void }) {
  const q = useProviderImage(image.id);
  const [large, setLarge] = useState(false);
  const src = q.data ? `data:${q.data.mediaType};base64,${q.data.base64}` : null;
  const box = cn("overflow-hidden rounded-md border border-border bg-surface-2", className);
  const ratio = { aspectRatio: `${image.width} / ${image.height}` };
  if (q.isPending)
    return (
      <SkeletonRegion label={ti.loadingImage} className={box} style={ratio}>
        <Skeleton className="h-full w-full rounded-none" />
      </SkeletonRegion>
    );
  if (!src)
    return (
      <div className={cn(box, "grid place-items-center gap-1 p-2 text-center text-caption text-subtle")} style={ratio}>
        <span>
          <ImageOff className="mx-auto h-4 w-4" /> {ti.gone}
        </span>
      </div>
    );
  const actions: MenuItem[] = [
    ...(draftKey ? [{ label: ti.toChat, icon: <Paperclip className="h-3.5 w-3.5" />, onSelect: () => void imageToChat(image, draftKey) }] : []),
    { label: ti.edit, icon: <Wand2 className="h-3.5 w-3.5" />, onSelect: () => useImageDialog.getState().show({ references: [imageReference(image)], ...(projectId !== undefined ? { projectId } : {}), ...(draftKey ? { draftKey } : {}) }) },
    { label: ti.copy, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void copyImage(q.data!) },
  ];
  return (
    <>
      <button
        type="button"
        className={cn(box, "relative z-10 block", !onClick && "cursor-zoom-in transition-[border-color] duration-120 hover:border-border-strong")}
        onClick={onClick ?? (() => setLarge(true))}
        onContextMenu={contextItems(() => [{ label: ti.enlarge, icon: <Maximize2 className="h-3.5 w-3.5" />, onSelect: () => setLarge(true) }, ...actions])}
        aria-label={onClick ? image.prompt : `${ti.enlarge}: ${image.prompt}`}
        title={onClick ? image.prompt : ti.enlarge}
      >
        <img src={src} alt={image.prompt} className="block h-full w-full object-contain" style={ratio} />
      </button>
      {large && <ImageViewer image={image} src={src} actions={actions} onClose={() => setLarge(false)} />}
    </>
  );
}

/** The image as large as the window allows, with what can be done with it. */
function ImageViewer({ image, src, actions, onClose }: { image: GeneratedImage; src: string; actions: MenuItem[]; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={image.prompt} hideHeader className="max-h-[94vh] w-fit max-w-[94vw]">
      <img src={src} alt={image.prompt} className="block min-h-0 max-w-full flex-auto object-contain" style={{ maxHeight: "calc(94vh - 4rem)" }} />
      <div className="flex shrink-0 items-center gap-2 px-4 py-3">
        <ProviderLogo id={image.provider} className="h-4 w-4" />
        <span className="min-w-0 flex-1 truncate text-small text-muted" title={image.prompt}>
          {image.prompt}
        </span>
        <span className="shrink-0 text-caption tabular-nums text-subtle">
          {image.width} × {image.height}
        </span>
        {actions.map((a) => (
          <Button
            key={a.label}
            size="sm"
            variant="ghost"
            onClick={() => {
              // The dialog for editing opens in place of this one.
              if (a.label !== ti.copy) onClose();
              a.onSelect?.();
            }}
          >
            {a.icon} {a.label}
          </Button>
        ))}
        <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label={t.ui.close}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    </Dialog>
  );
}
