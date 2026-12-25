import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Info } from "lucide-react";
import { afterEach, expect, it, vi } from "vitest";
import { useUi } from "@/stores/ui";
import { MenuDialog, MenuDialogSkeleton } from "./MenuDialog";

const groups = [{ label: null, sections: (["a", "b"] as const).map((id) => ({ id, label: id, hint: id, Icon: Info })) }];
const dialog = (open: boolean, current: "a" | "b") => (
  <MenuDialog open={open} onClose={() => {}} title="Fenster" menuLabel="Menü" groups={groups} current={current} onSelect={() => {}} heading={current}>
    <p>Inhalt</p>
  </MenuDialog>
);
afterEach(cleanup);

const enters = () => !screen.getByRole("dialog").className.includes("animate-none!");
const rises = () => screen.getByText("Inhalt").parentElement!.classList.contains("stagger");

it("does not enter a second time when it takes the place of its skeleton", () => {
  const { rerender } = render(<MenuDialogSkeleton title="Fenster" onClose={() => {}} />);
  expect(enters()).toBe(true);
  rerender(dialog(true, "a"));
  expect(enters()).toBe(false);
  rerender(dialog(false, "a"));
  rerender(dialog(true, "a"));
  expect(enters()).toBe(true);
});

it("opens with its page in place; only a page chosen afterwards rises in", () => {
  const { rerender } = render(dialog(false, "a"));
  rerender(dialog(true, "b"));
  expect(rises()).toBe(false);
  rerender(dialog(true, "a"));
  expect(rises()).toBe(true);
});

it("leads from the open window straight to the entry of the sidebar that was clicked", async () => {
  useUi.setState({ view: "home", settingsOpen: true });
  const onClose = vi.fn();
  render(
    <>
      <button data-nav="sessions" />
      <MenuDialog open onClose={onClose} title="Fenster" menuLabel="Menü" groups={groups} current="a" onSelect={() => {}} heading="a">
        <p>Inhalt</p>
      </MenuDialog>
    </>,
  );
  document.querySelector<HTMLElement>("[data-nav]")!.getBoundingClientRect = () => new DOMRect(10, 10, 100, 30);
  // Radix listens for presses outside from the next task on.
  await new Promise((r) => setTimeout(r, 10));
  // Radix waits for the whole click before it reports the press.
  const press = (x: number) => {
    for (const type of ["pointerdown", "pointerup", "click"]) fireEvent(document.body, Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 20, button: 0 }), { pointerType: "mouse" }));
  };
  press(50);
  await waitFor(() => expect(useUi.getState()).toMatchObject({ view: "sessions", settingsOpen: false }));
  expect(onClose).not.toHaveBeenCalled();
  // next to the sidebar the window only closes
  press(500);
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});
