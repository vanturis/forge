import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { toast } from "@/stores/toast";
import { NO_FILES, NO_IMAGES, useDrafts, type PendingFile } from "@/stores/drafts";
import { prepareImage, uploadFile } from "@/lib/attachments";
import { errorMessage } from "@/lib/rpc";
import { t } from "@/i18n";

export const MAX_ATTACHMENTS = 10;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;
const PASTE_EXT: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/bmp": ".bmp", "application/pdf": ".pdf" };

/** A pasted file on its way to the sidecar; shown as a placeholder chip. */
export interface PreparingFile {
  id: string;
  name: string;
  isImage: boolean;
}

/** Name for a pasted file without one; the sidecar takes the type from the extension, so it matches the content. */
export function pastedName(f: File, base = "einfuegung"): string {
  return f.name || `${base}-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}${PASTE_EXT[f.type] ?? ".txt"}`;
}

/**
 * A pasted file uploaded to the sidecar, images first scaled down to what the API takes. The draft
 * then holds only a path: no protocol line and no chat window move carries the content.
 */
export async function uploadPasted(f: File, name: string, id: string = crypto.randomUUID()): Promise<PendingFile> {
  const isImage = f.type.startsWith("image/");
  const { blob, name: stored } = isImage ? await prepareImage(f, name) : { blob: f, name };
  const path = await uploadFile(blob, stored);
  return { id, name: stored, attachment: { kind: "path", path }, preview: isImage ? URL.createObjectURL(blob) : null, isImage };
}

/**
 * Composers that take dropped files alone while they are open (the input of a subagent's view over
 * the chat): the composers below them leave the drop to them.
 */
let exclusiveDrops = 0;

/** The drop event reaches every composer of the window; true when it points at another area of the split view. */
function inOtherArea(el: HTMLElement | null | undefined, position: { x: number; y: number }): boolean {
  const own = el?.closest("[data-split-area]");
  if (!own) return false;
  // Tauri reports device pixels.
  const scale = window.devicePixelRatio || 1;
  return !own.contains(document.elementFromPoint(position.x / scale, position.y / scale));
}

/**
 * Attachments of one composer draft: file picker, native drag and drop and pasted files. `exclusive`:
 * dropped files go only here while this composer is mounted. `within`: an element of the composer; in the
 * split view it takes only what is dropped on its own area. `onImages`: images were added and got these
 * numbers; the composer writes them into its text.
 */
export function useAttachments(draftKey: string, { exclusive = false, within, onImages }: { exclusive?: boolean; within?: RefObject<HTMLElement | null>; onImages?: (numbers: number[]) => void } = {}) {
  const files = useDrafts((s) => s.drafts[draftKey]?.files ?? NO_FILES);
  const images = useDrafts((s) => s.drafts[draftKey]?.images ?? NO_IMAGES);
  const added = useRef(onImages);
  useEffect(() => {
    added.current = onImages;
  });
  const setFiles = useCallback((fn: (cur: PendingFile[]) => PendingFile[]) => useDrafts.getState().updateFiles(draftKey, fn), [draftKey]);
  const [dragging, setDragging] = useState(false);
  const [preparing, setPreparing] = useState<PreparingFile[]>([]);
  const running = useRef(new Set<Promise<boolean>>());

  const addPaths = useCallback(
    (paths: string[]) => {
      const room = MAX_ATTACHMENTS - (useDrafts.getState().drafts[draftKey]?.files.length ?? 0);
      if (paths.length > room) toast.info(t.chat.attachments.max(MAX_ATTACHMENTS));
      const add = paths.slice(0, Math.max(0, room)).map((p) => ({
        id: crypto.randomUUID(),
        name: p.split(/[\\/]/).pop() ?? p,
        attachment: { kind: "path" as const, path: p },
        preview: null,
        isImage: IMAGE_EXT.test(p),
      }));
      setFiles((cur) => [...cur, ...add]);
      const numbered = useDrafts.getState().drafts[draftKey]?.images ?? NO_IMAGES;
      const numbers = add.filter((f) => f.isImage).map((f) => numbered.indexOf(f.id) + 1);
      if (numbers.length) added.current?.(numbers);
    },
    [draftKey, setFiles],
  );

  /** Pasted files go to the sidecar right away (uploadPasted); false when that failed. */
  const addBlob = async (f: File, id: string): Promise<boolean> => {
    const name = pastedName(f);
    setPreparing((p) => [...p, { id, name, isImage: f.type.startsWith("image/") }]);
    try {
      const file = await uploadPasted(f, name, id);
      setFiles((cur) => [...cur, file]);
      return true;
    } catch (e) {
      useDrafts.getState().releaseImage(draftKey, id);
      toast.error(t.chat.attachments.notAdded, `${name}: ${errorMessage(e)}`);
      return false;
    } finally {
      setPreparing((p) => p.filter((x) => x.id !== id));
    }
  };

  const addBlobs = async (list: File[]) => {
    const room = MAX_ATTACHMENTS - files.length - preparing.length;
    if (list.length > room) toast.info(t.chat.attachments.max(MAX_ATTACHMENTS));
    const taken = list.slice(0, Math.max(0, room)).map((f) => ({ f, id: crypto.randomUUID() }));
    // Numbered before the upload, so the mark stands where the image was pasted, however long that takes.
    const numbers = taken.filter(({ f }) => f.type.startsWith("image/")).map(({ id }) => useDrafts.getState().reserveImage(draftKey, id));
    if (numbers.length) added.current?.(numbers);
    const jobs = taken.map(({ f, id }) => {
      const job = addBlob(f, id).finally(() => running.current.delete(job));
      running.current.add(job);
      return job;
    });
    await Promise.all(jobs);
  };

  /**
   * The draft's attachments once every pasted file is uploaded; sending waits for it. Null when one of
   * them failed meanwhile: the message must not go out without it.
   */
  const settled = useCallback(async (): Promise<PendingFile[] | null> => {
    const uploads = await Promise.all([...running.current]);
    if (uploads.includes(false)) return null;
    return useDrafts.getState().drafts[draftKey]?.files ?? NO_FILES;
  }, [draftKey]);

  const remove = (f: PendingFile) => {
    if (f.preview) URL.revokeObjectURL(f.preview);
    setFiles((cur) => cur.filter((x) => x.id !== f.id));
  };

  // Native drag and drop (Tauri delivers real file paths).
  useEffect(() => {
    // The listener arrives asynchronously; when cleanup ran first it is removed right away.
    let cancelled = false;
    let unlisten: (() => void) | null = null;
    if (exclusive) exclusiveDrops++;
    void getCurrentWebview()
      .onDragDropEvent((e) => {
        if (!exclusive && exclusiveDrops > 0) return setDragging(false);
        if (e.payload.type !== "leave" && inOtherArea(within?.current, e.payload.position)) return setDragging(false);
        if (e.payload.type === "over" || e.payload.type === "enter") setDragging(true);
        else if (e.payload.type === "leave") setDragging(false);
        else if (e.payload.type === "drop") {
          setDragging(false);
          addPaths(e.payload.paths);
        }
      })
      .then((u) => {
        if (cancelled) u();
        else unlisten = u;
      });
    return () => {
      cancelled = true;
      if (exclusive) exclusiveDrops--;
      unlisten?.();
    };
  }, [addPaths, exclusive, within]);

  const pick = async () => {
    const r = await open({
      multiple: true,
      title: t.chat.composer.attach,
      filters: [
        { name: t.chat.attachments.filterSupported, extensions: ["png", "jpg", "jpeg", "gif", "webp", "pdf", "txt", "md", "json", "csv", "log", "ts", "tsx", "js", "py", "rs", "go", "java", "cs", "html", "css", "yaml", "yml", "toml", "xml", "sql"] },
        { name: t.chat.attachments.filterAll, extensions: ["*"] },
      ],
    });
    if (Array.isArray(r)) addPaths(r);
    else if (typeof r === "string") addPaths([r]);
  };

  return { files, images, preparing, dragging, addBlobs, settled, remove, pick, full: files.length + preparing.length >= MAX_ATTACHMENTS };
}
