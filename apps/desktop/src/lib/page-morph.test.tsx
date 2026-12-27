import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { View } from "@/stores/ui";
import { usePageMorph } from "./page-morph";

const built: View[] = [];
function Main({ view }: { view: View }) {
  const shown = usePageMorph(view, null);
  if (built.at(-1) !== shown) built.push(shown);
  return (
    <main data-shell>
      <div key={shown} data-view={shown}>
        {shown}
      </div>
    </main>
  );
}

const animate = vi.fn(() => ({ cancel: vi.fn(), reverse: vi.fn(), finish: vi.fn(), onfinish: null }));

beforeEach(() => {
  vi.useFakeTimers();
  built.length = 0;
  animate.mockClear();
  Object.assign(Element.prototype, { animate });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete (Element.prototype as { animate?: unknown }).animate;
});

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe("usePageMorph", () => {
  it("shows the next view after the short way out", async () => {
    const { rerender } = render(<Main view="home" />);
    rerender(<Main view="projects" />);
    expect(screen.getByText("home")).toBeTruthy();
    await wait(100);
    expect(screen.getByText("projects")).toBeTruthy();
  });

  it("builds only the last of several quick choices", async () => {
    const { rerender } = render(<Main view="home" />);
    for (const view of ["projects", "sessions", "workspace"] as const) {
      rerender(<Main view={view} />);
      await wait(20);
    }
    await wait(100);
    expect(built).toEqual(["home", "workspace"]);
  });

  it("stays when the reader returns at once", async () => {
    const { rerender } = render(<Main view="home" />);
    rerender(<Main view="projects" />);
    await wait(20);
    rerender(<Main view="home" />);
    await wait(300);
    expect(built).toEqual(["home"]);
    // and the next choice still works
    rerender(<Main view="sessions" />);
    await wait(100);
    expect(screen.getByText("sessions")).toBeTruthy();
  });

  it("is not held up by something else that updates all the time", async () => {
    let tick = () => {};
    function Stream() {
      const [n, setN] = useState(0);
      tick = () => setN((x) => x + 1);
      return <i>{n}</i>;
    }
    const ui = (view: View) => (
      <>
        <Main view={view} />
        <Stream />
      </>
    );
    const { rerender } = render(ui("home"));
    rerender(ui("projects"));
    for (let i = 0; i < 32; i++) {
      await wait(8);
      act(() => tick());
    }
    expect(screen.getByText("projects")).toBeTruthy();
  });

  it("switches at once where nothing can move", () => {
    delete (Element.prototype as { animate?: unknown }).animate;
    const { rerender } = render(<Main view="home" />);
    rerender(<Main view="workspace" />);
    expect(screen.getByText("workspace")).toBeTruthy();
  });
});
