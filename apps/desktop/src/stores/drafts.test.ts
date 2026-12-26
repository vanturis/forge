import { beforeEach, describe, expect, it } from "vitest";
import { useDrafts, type PendingFile } from "./drafts";

const image = (id: string): PendingFile => ({ id, name: `${id}.png`, attachment: { kind: "path", path: id }, preview: null, isImage: true });
const draft = () => useDrafts.getState().drafts.k!;
const s = useDrafts.getState;

beforeEach(() => useDrafts.setState({ drafts: {} }));

describe("numbers of the images in a draft", () => {
  it("keeps the order in which they were pasted, whichever upload is done first", () => {
    expect([s().reserveImage("k", "a"), s().reserveImage("k", "b")]).toEqual([1, 2]);
    s().setText("k", "[Bild #1] [Bild #2]");
    s().updateFiles("k", (cur) => [...cur, image("b")]);
    s().updateFiles("k", (cur) => [...cur, image("a")]);
    expect(draft().files.map((f) => f.id)).toEqual(["a", "b"]);
    expect(draft().text).toBe("[Bild #1] [Bild #2]");
  });

  it("closes the gap of an upload that failed and of an image taken out", () => {
    for (const id of ["a", "b", "c"]) s().reserveImage("k", id);
    s().setText("k", "x [Bild #1] y [Bild #2] z [Bild #3]");
    s().updateFiles("k", (cur) => [...cur, image("a"), image("c")]);
    s().releaseImage("k", "b");
    expect(draft().text).toBe("x [Bild #1] y z [Bild #2]");
    s().updateFiles("k", (cur) => cur.filter((f) => f.id !== "a"));
    expect(draft().text).toBe("x y z [Bild #1]");
  });
});
