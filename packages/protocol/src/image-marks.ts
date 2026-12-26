/** Where an image stands in a message: "[Bild #2]", counted among the images attached to it. Both languages count, so a text survives a change of the language. */
const MARK = /\[(?:Bild|Image) #(\d{1,2})\]/g;

export interface ImageMark {
  start: number;
  end: number;
  /** the image's number, from 1 */
  image: number;
}

/** `count`: images there are; a number beyond that is only text. */
export function findImageMarks(text: string, count = Infinity): ImageMark[] {
  if (!text.includes("#") || count < 1) return [];
  return [...text.matchAll(MARK)].map((m) => ({ start: m.index, end: m.index + m[0].length, image: Number(m[1]) })).filter((m) => m.image >= 1 && m.image <= count);
}

/** The text with other numbers in its marks; null takes a mark out, with the space behind it. */
export function renumberImages(text: string, next: (image: number) => number | null): string {
  let out = "";
  let at = 0;
  let gone = false;
  for (const m of findImageMarks(text)) {
    const to = next(m.image);
    if (to === m.image) continue;
    out += text.slice(at, m.start);
    at = m.end;
    gone = to === null;
    if (to !== null) out += text.slice(m.start, m.end).replace(/\d+/, String(to));
    else if (text[at] === " " && (!out || /\s$/.test(out))) at++;
  }
  const rest = text.slice(at);
  // The space in front of a mark at the very end went in with it.
  return gone && !rest ? out.replace(/ $/, "") : out + rest;
}

/** The words alone, for a title or the list of sent messages, where the images are missing. */
export const withoutImageMarks = (text: string): string => renumberImages(text, () => null).trim();
