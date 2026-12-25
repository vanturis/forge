import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { useUi } from "@/stores/ui";
import { useNarrowFold } from "./narrow-window";

let change = () => {};
const query = { matches: false, addEventListener: (_: string, f: () => void) => (change = f), removeEventListener: () => {} };
const resize = (narrow: boolean) => {
  query.matches = narrow;
  change();
};

beforeEach(() => {
  localStorage.clear();
  query.matches = false;
  useUi.setState({ sidebarCollapsed: false });
  vi.stubGlobal("matchMedia", () => query);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const rail = () => useUi.getState().sidebarCollapsed;

describe("sidebar in a narrow window", () => {
  it("folds and comes back with the room", () => {
    renderHook(() => useNarrowFold());
    resize(true);
    expect(rail()).toBe(true);
    resize(false);
    expect(rail()).toBe(false);
  });

  it("leaves a sidebar folded that the user folded", () => {
    useUi.setState({ sidebarCollapsed: true });
    renderHook(() => useNarrowFold());
    resize(true);
    resize(false);
    expect(rail()).toBe(true);
  });

  it("unfolds at the next start in a wide window", () => {
    const first = renderHook(() => useNarrowFold());
    resize(true);
    first.unmount();
    query.matches = false;
    renderHook(() => useNarrowFold());
    expect(rail()).toBe(false);
  });
});
