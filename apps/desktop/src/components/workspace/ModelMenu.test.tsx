import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Session } from "@forge/protocol";
import { ModelMenu } from "./ModelMenu";

afterEach(cleanup);

const models = [
  { value: "opus", label: "Opus 5.6" },
  { value: "sonnet", label: "Sonnet 5.6" },
  { value: "claude-opus-5-5", label: "Opus 5.5", section: "Ältere Modelle" },
];

function show(over: Partial<Parameters<typeof ModelMenu>[0]> = {}) {
  const props = { agent: "claude" as const, others: [], onAgent: vi.fn(), onOpen: vi.fn(), label: "Opus 5.6", models, model: "opus", onModel: vi.fn(), effortLevels: ["low", "high"] as const, effort: "high" as const, onEffort: vi.fn(), disabled: false, fastSession: null, onFast: vi.fn(async () => {}), ...over };
  render(<ModelMenu {...props} />);
  fireEvent.keyDown(screen.getByRole("button", { name: /^Modell und Effort/ }), { key: "Enter" });
  return props;
}

describe("model button of the composer", () => {
  it("names model and effort, and changes both from one menu", async () => {
    const p = show();
    expect(screen.getByRole("menuitemcheckbox", { name: "Opus 5.6" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Ältere Modelle")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("menuitem", { name: /^Effort/ }), { key: "ArrowRight" });
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "low" }));
    expect(p.onEffort).toHaveBeenCalledWith("low");
  });

  it("keeps model and effort while Claude works", () => {
    const p = show({ disabled: true });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Sonnet 5.6" }));
    expect(p.onModel).not.toHaveBeenCalled();
  });

  it("lets another provider lead the session, with one of its models", async () => {
    const p = show({ others: [{ agent: "codex", models: [{ value: "gpt-6-luna", label: "GPT-6-Luna" }] }, { agent: "antigravity", models: null }] });
    expect(p.onOpen).toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("menuitem", { name: /Codex/ }), { key: "ArrowRight" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "GPT-6-Luna" }));
    expect(p.onAgent).toHaveBeenCalledWith("codex", "gpt-6-luna");
  });

  it("keeps the provider while the session works", async () => {
    const p = show({ disabled: true, others: [{ agent: "codex", models: [{ value: "gpt-6-luna", label: "GPT-6-Luna" }] }] });
    fireEvent.keyDown(screen.getByRole("menuitem", { name: /Codex/ }), { key: "ArrowRight" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "GPT-6-Luna" }));
    expect(p.onAgent).not.toHaveBeenCalled();
  });

  it("asks before Fast Mode costs money, not when switching it off", async () => {
    const on = show({ fastSession: { fastMode: true, fast: { state: "on", reason: null } } as Session });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: /Fast Mode/ }));
    expect(on.onFast).toHaveBeenCalledWith(false);
    cleanup();
    const off = show({ fastSession: {} as Session });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: /Fast Mode/ }));
    expect(await screen.findByText("Fast Mode einschalten?")).toBeTruthy();
    expect(off.onFast).not.toHaveBeenCalled();
  });
});
