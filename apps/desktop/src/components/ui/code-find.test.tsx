import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { CodeEditor } from "./code-editor-impl";
import { CodeView } from "./code-view-impl";

beforeAll(() => {
  // jsdom has no layout; CodeMirror measures the text to scroll to a match.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});
afterEach(cleanup);

const TEXT = "Eins eins\nzwei EINS\neinsam";

async function open() {
  const find = createRef<(() => void) | null>() as { current: (() => void) | null };
  render(<CodeView path="a.txt" content={TEXT} findRef={find} />);
  await waitFor(() => expect(document.querySelector(".cm-content")).toBeTruthy());
  await waitFor(() => {
    find.current?.();
    expect(screen.getByRole("search")).toBeTruthy();
  });
  return screen.getByRole("textbox", { name: "Suchbegriff" }) as HTMLInputElement;
}

describe("search in a file", () => {
  it("counts, steps with Enter in both directions and wraps around", async () => {
    const input = await open();
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "eins" } });
    expect(await screen.findByText("1 von 4")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("2 von 4")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(screen.getByText("4 von 4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Nur ganze Wörter" }));
    expect(screen.getByText(/von 3$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Groß- und Kleinschreibung beachten" }));
    expect(screen.getByText(/von 1$/)).toBeTruthy();
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("search")).toBeNull());
  });

  it("says when an expression is invalid or nothing matches, and offers no replacing in a preview", async () => {
    const input = await open();
    fireEvent.change(input, { target: { value: "(" } });
    expect(screen.getByText("Keine Treffer")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Regulärer Ausdruck" }));
    expect(screen.getByText("Ungültiger Ausdruck")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Ersetzen durch" })).toBeNull();
  });

  it("replaces in an editor", async () => {
    let value = "alt und alt";
    render(<CodeEditor value={value} onChange={(v) => (value = v)} language="text" ariaLabel="Text" />);
    await waitFor(() => expect(document.querySelector(".cm-content")).toBeTruthy());
    fireEvent.keyDown(document.querySelector(".cm-content")!, { key: "f", ctrlKey: true });
    fireEvent.change(await screen.findByRole("textbox", { name: "Suchbegriff" }), { target: { value: "alt" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Ersetzen durch" }), { target: { value: "neu" } });
    fireEvent.click(screen.getByRole("button", { name: "Alle ersetzen" }));
    expect(value).toBe("neu und neu");
  });
});
