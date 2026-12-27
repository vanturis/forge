import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { LeavingRows } from "./leaving-rows";

const animate = vi.fn(() => ({ onfinish: null as (() => void) | null }));

const list = (ids: string[], broken?: string) => (
  <LeavingRows order={ids}>
    {ids.map((id) => (
      <div key={id} data-glide={id}>
        <span role="tab" data-session-tab={id} data-shatters={id === broken ? "" : undefined}>
          {id}
        </span>
      </div>
    ))}
  </LeavingRows>
);
const pictures = () => [...document.querySelector(".leaving-rows")!.children];

beforeEach(() => {
  animate.mockClear();
  Object.defineProperty(Element.prototype, "animate", { value: animate, configurable: true });
});
afterEach(() => {
  cleanup();
  delete (Element.prototype as Partial<Element>).animate;
});

describe("LeavingRows", () => {
  it("shows a picture of a removed row that nothing can find, until it has faded", () => {
    const { rerender, queryAllByRole } = render(list(["a", "b"]));
    rerender(list(["b"]));
    expect(pictures().map((p) => p.textContent)).toEqual(["a"]);
    expect(queryAllByRole("tab").map((x) => x.textContent)).toEqual(["b"]);
    expect(document.querySelectorAll("[data-session-tab]")).toHaveLength(1);
    animate.mock.results[0]!.value.onfinish!();
    expect(pictures()).toEqual([]);
  });

  it("also lets the last row leave", () => {
    const { rerender } = render(list(["a"]));
    rerender(list([]));
    expect(pictures()).toHaveLength(1);
  });

  it("leaves alone what breaks into pixels and what did not change", () => {
    const { rerender } = render(list(["a", "b"], "a"));
    rerender(list(["a", "b"], "a"));
    expect(animate).not.toHaveBeenCalled();
    rerender(list(["b"], "a"));
    expect(pictures()).toEqual([]);
  });
});
