import { cleanup, render } from "@testing-library/react";
import type * as ReactMarkdownModule from "react-markdown";
import { afterEach, expect, it, vi } from "vitest";

const parses = vi.hoisted(() => vi.fn());
vi.mock("react-markdown", async (original) => {
  const real = await original<typeof ReactMarkdownModule>();
  return {
    ...real,
    default: (props: Parameters<typeof real.default>[0]) => {
      parses(props.children);
      return real.default(props);
    },
  };
});
const { Markdown, StreamingMarkdown } = await import("./Markdown");

afterEach(() => {
  cleanup();
  parses.mockClear();
});

it("parses a text once, also when its row leaves the list and comes back", () => {
  const first = render(<Markdown text="Ein **fetter** Satz" />);
  const html = first.container.innerHTML;
  first.unmount();
  const again = render(<Markdown text="Ein **fetter** Satz" />);
  expect(again.container.innerHTML).toBe(html);
  expect(html).toContain("<strong>fetter</strong>");
  expect(parses).toHaveBeenCalledTimes(1);
});

it("does not keep the steps of a text that is still being written", () => {
  const { rerender } = render(<StreamingMarkdown text={"Fertig.\n\nHal"} />);
  rerender(<StreamingMarkdown text={"Fertig.\n\nHallo"} />);
  expect(parses.mock.calls.map(([t]) => t)).toEqual(["Fertig.", "Hal", "Hallo"]);
  cleanup();
  render(<StreamingMarkdown text={"Fertig.\n\nHal"} />);
  expect(parses.mock.calls.map(([t]) => t).slice(3)).toEqual(["Hal"]);
});
