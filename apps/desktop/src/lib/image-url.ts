export interface ImageData64 {
  mediaType: string;
  base64: string;
}

/** Bytes of a base64 text; the built-in decoder where the WebView has it. */
function bytes(base64: string): Uint8Array<ArrayBuffer> {
  const native = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }).fromBase64;
  if (native) return native.call(Uint8Array, base64);
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

/** Without fetch("data:…"): the content security policy of the window blocks it. */
export const imageBlob = (img: ImageData64) => new Blob([bytes(img.base64)], { type: img.mediaType });

const urls = new WeakMap<ImageData64, string>();
const gone = typeof FinalizationRegistry === "function" ? new FinalizationRegistry<string>((url) => URL.revokeObjectURL(url)) : null;

/**
 * Address of an image for <img>. A data: address of several MB would be a text the page carries along, compares
 * and decodes again with every row that scrolls back in; a blob is decoded once and kept by the browser.
 * It lives as long as the image object itself, e.g. in the query cache.
 */
export function imageUrl(img: ImageData64): string {
  let url = urls.get(img);
  if (url === undefined) {
    try {
      url = URL.createObjectURL(imageBlob(img));
      gone?.register(img, url);
    } catch {
      url = `data:${img.mediaType};base64,${img.base64}`;
    }
    urls.set(img, url);
  }
  return url;
}
