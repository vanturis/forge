import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Info } from "lucide-react";
import { afterEach, expect, it, vi } from "vitest";
import { t } from "@/i18n";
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

it.each(["window", "skeleton"])("stays open on a press beside it, closes with X and Escape (%s)", async (kind) => {
  const onClose = vi.fn();
  render(
    kind === "skeleton" ? (
      <MenuDialogSkeleton title="Fenster" onClose={onClose} />
    ) : (
      <MenuDialog open onClose={onClose} title="Fenster" menuLabel="Menü" groups={groups} current="a" onSelect={() => {}} heading="a">
        <p>Inhalt</p>
      </MenuDialog>
    ),
  );
  // Radix listens for presses outside from the next task on.
  await new Promise((r) => setTimeout(r, 10));
  for (const type of ["pointerdown", "pointerup", "click"]) fireEvent(document.body, Object.assign(new MouseEvent(type, { bubbles: true, button: 0 }), { pointerType: "mouse" }));
  await new Promise((r) => setTimeout(r, 10));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: t.ui.close }));
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(2);
});
