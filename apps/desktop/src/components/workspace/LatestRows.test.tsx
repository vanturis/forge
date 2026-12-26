import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LatestRows } from "./LatestRows";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `r${i}` }));
const view = (n: number) => <LatestRows items={rows(n)}>{(x) => <p key={x.key}>{x.key}</p>}</LatestRows>;
const shown = () => screen.getAllByText(/^r\d+$/).map((e) => e.textContent);

afterEach(cleanup);

describe("LatestRows", () => {
  it("builds a short list whole", () => {
    render(view(5));
    expect(shown()).toHaveLength(5);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("builds only the end of a long list and the rows above on demand", () => {
    render(view(100));
    expect(shown()).toEqual(rows(100).slice(60).map((r) => r.key));
    fireEvent.click(screen.getByRole("button"));
    expect(shown()[0]).toBe("r20");
    fireEvent.click(screen.getByRole("button"));
    expect(shown()).toHaveLength(100);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps the rows shown when new ones arrive", () => {
    const r = render(view(100));
    r.rerender(view(130));
    expect(shown()[0]).toBe("r60");
    expect(shown().at(-1)).toBe("r129");
  });
});
