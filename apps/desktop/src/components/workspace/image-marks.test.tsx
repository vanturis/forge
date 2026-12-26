import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { deleteImageMark, insertImageMarks } from "./image-marks";
import { MentionedText } from "./project-mentions";
import { PendingMessages } from "./PendingMessages";

vi.mock("@/lib/rpc", async (original) => ({ ...(await original<object>()), rpc: vi.fn(async () => []) }));
afterEach(cleanup);

describe("marks of images", () => {
  it("go to the cursor with a space to their neighbours", () => {
    expect(insertImageMarks("Der hier ist", 8, 8, [1])).toEqual({ text: "Der hier [Bild #1] ist", caret: 19 });
    expect(insertImageMarks("", 0, 0, [1, 2])).toEqual({ text: "[Bild #1] [Bild #2] ", caret: 20 });
  });

  it("go as a whole with one key, but only those of an image", () => {
    expect(deleteImageMark("a [Bild #1] b", 11, "Backspace", 1)).toEqual({ text: "a  b", caret: 2 });
    expect(deleteImageMark("a [Bild #1] b", 2, "Delete", 1)).toEqual({ text: "a  b", caret: 2 });
    expect(deleteImageMark("a [Bild #1] b", 11, "Backspace", 0)).toBeNull();
    expect(deleteImageMark("a [Bild #1] b", 5, "Backspace", 1)).toBeNull();
  });

  it("stand out in a sent message and say which image is pointed at", () => {
    const onHot = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MentionedText text="Hier [Bild #1] und [Bild #2]" projectId="p" images={1} onHot={onHot} />
      </QueryClientProvider>,
    );
    const mark = screen.getByText("[Bild #1]");
    fireEvent.mouseEnter(mark);
    fireEvent.mouseLeave(mark);
    expect(onHot.mock.calls).toEqual([[1], [null]]);
    // There is no second image: only text.
    expect(screen.queryByText("[Bild #2]")).toBeNull();
  });

  it("stand out while the message is on its way", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PendingMessages items={[{ id: 1, text: "Sieh [Bild #1]", files: ["a.png"], afterSeq: 0 } as never]} />
      </QueryClientProvider>,
    );
    expect(screen.getByText("[Bild #1]").className).toContain("text-accent");
  });
});
