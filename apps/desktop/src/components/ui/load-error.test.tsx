import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useToasts } from "@/stores/toast";
import { LoadError } from "./load-error";

let text = 0;
beforeEach(() => useToasts.setState({ toasts: [] }));
afterEach(cleanup);

describe("LoadError", () => {
  it("notifies instead of showing a box, and leaves loaded content alone", () => {
    const refetch = vi.fn();
    const { container } = render(<LoadError query={{ error: new Error("weg"), data: [], refetch }} title={`Projekte ${++text}`} />);
    expect(container.innerHTML).toBe("");
    const [toast] = useToasts.getState().toasts;
    expect(toast).toMatchObject({ tone: "error", title: `Projekte ${text}`, body: "weg" });
    toast!.action!.onClick();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("holds the place of missing content with a quiet line to load again", () => {
    const refetch = vi.fn();
    render(<LoadError query={{ error: new Error("weg"), refetch }} title={`Liste ${++text}`} />);
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Erneut laden" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("says the same failure once, another one and a failure after trying again anew", () => {
    const title = `Verlauf ${++text}`;
    const show = (message: string) => <LoadError query={{ error: new Error(message), refetch: () => {} }} title={title} />;
    const { rerender } = render(show("weg"));
    rerender(show("weg"));
    expect(useToasts.getState().toasts).toHaveLength(1);
    rerender(show("kaputt"));
    expect(useToasts.getState().toasts).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Erneut laden" }));
    rerender(show("kaputt"));
    expect(useToasts.getState().toasts).toHaveLength(3);
  });
});
