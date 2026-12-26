import { describe, expect, it } from "vitest";
import { imageBlob, imageUrl } from "./image-url";

describe("imageUrl", () => {
  it("gives the bytes of the image an address of their own, the same one for the same image", async () => {
    const img = { mediaType: "image/png", base64: "UE5H" };
    const blob = imageBlob(img);
    expect(blob.type).toBe("image/png");
    expect(blob.size).toBe(3);
    expect(imageUrl(img)).toMatch(/^blob:/);
    expect(imageUrl(img)).toBe(imageUrl(img));
    expect(imageUrl({ ...img })).not.toBe(imageUrl(img));
  });
});
