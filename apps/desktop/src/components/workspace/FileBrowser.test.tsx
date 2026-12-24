import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useUi } from "@/stores/ui";
import { FileBrowser } from "./FileBrowser";

afterEach(cleanup);

function setup(panel = false) {
  const qc = new QueryClient();
  qc.setQueryData(["paletteFiles", "p"], ["one/a.ts", "two/A.ts", "two/b.js"].map((path) => ({ path, name: path.split("/")[1] })));
  const find = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <FileBrowser project={{ id: "p", path: "C:/p" }} findInFile={panel ? undefined : { current: find }}><button>Ordner</button></FileBrowser>
    </QueryClientProvider>,
  );
  return { find, input: screen.getByRole("textbox") as HTMLInputElement };
}

it("searches unopened folders, navigates with the keyboard and returns to the tree", () => {
  const { find, input } = setup();
  fireEvent.keyDown(document.body, { key: "f", ctrlKey: true });
  expect(find).toHaveBeenCalledOnce();
  fireEvent.keyDown(document.body, { key: "f", ctrlKey: true, shiftKey: true });
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "a.ts" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(useUi.getState().selectedFile.p).toBe("two/A.ts");
  fireEvent.change(input, { target: { value: "TWO\\b" } });
  expect(screen.getByTitle("two/b.js")).toBeTruthy();
  // A name that matches comes before a folder that does.
  fireEvent.change(input, { target: { value: "b" } });
  expect(screen.getAllByTitle(/\//)[0]?.title).toBe("two/b.js");
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input.value).toBe("");
  expect(screen.getByRole("button", { name: "Ordner" })).toBeTruthy();
});

it("keeps the chat shortcut outside the side panel and respects dialogs", () => {
  const { input } = setup(true);
  const folder = screen.getByText("Ordner");
  const ctrlF = { key: "f", ctrlKey: true };
  expect(fireEvent.keyDown(document.body, ctrlF)).toBe(true);
  const dialog = render(<div role="dialog" />);
  expect(fireEvent.keyDown(folder, ctrlF)).toBe(true);
  dialog.unmount();
  expect(fireEvent.keyDown(folder, ctrlF)).toBe(false);
  expect(document.activeElement).toBe(input);
});
