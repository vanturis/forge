import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Session } from "@forge/protocol";
import { t } from "@/i18n";
import { useCardStore } from "@/stores/card-state";
import { EffortSlider } from "./EffortSlider";
import { heatAt, sparkCount } from "./effort-embers";
import { ModelPicker } from "./ModelPicker";
import { lowerEffort, SpeedMenu } from "./SpeedMenu";

const LEVELS: string[] = ["low", "medium", "high", "xhigh", "max"];
const c = t.chat.composer;

beforeEach(() => useCardStore.setState({ values: new Map() }));
afterEach(cleanup);

describe("EffortSlider", () => {
  it("steps with the keyboard and names the level", () => {
    const onChange = vi.fn();
    render(<EffortSlider value="medium" levels={LEVELS} onChange={onChange} />);
    const slider = screen.getByRole("slider", { name: c.effort });
    expect(slider.getAttribute("aria-valuetext")).toBe("Medium");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    fireEvent.keyDown(slider, { key: "End" });
    fireEvent.keyDown(slider, { key: "Home" });
    expect(onChange.mock.calls).toEqual([["high"], ["max"], [null]]);
  });

  it("does nothing while disabled", () => {
    const onChange = vi.fn();
    render(<EffortSlider value={null} levels={LEVELS} onChange={onChange} disabled />);
    fireEvent.keyDown(screen.getByRole("slider"), { key: "End" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("glows hotter to the right and throws more sparks the higher it stands", () => {
    const row = [0, 12, 24, 36, 48, 59].map((x) => heatAt(x, 0, 60, 60, 0));
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect([row[0], row.at(-1)]).toEqual([0, 8]);
    expect([0, 0.5, 1].map(sparkCount)).toEqual([0, 2, 9]);
  });
});

describe("ModelPicker", () => {
  const models = [{ value: "opus", label: "Opus 5.6" }, { value: "sonnet", label: "Sonnet 5.6" }, { value: "claude-opus-5-5", label: "Opus 5.5", section: "Ältere Modelle" }];
  const show = (over: Partial<Parameters<typeof ModelPicker>[0]> = {}) => {
    const props = { agent: "claude" as const, others: [], onAgent: vi.fn(), onOpen: vi.fn(), label: "Opus 5.6", models, model: "opus", onModel: vi.fn(), disabled: false, ...over };
    render(<ModelPicker {...props} />);
    fireEvent.click(screen.getByRole("button", { name: `${c.model}: Opus 5.6` }));
    return props;
  };
  const codex = { agent: "codex" as const, models: [{ value: "gpt-6-luna", label: "GPT-6-Luna" }] };

  it("filters the list and takes the match with Enter", () => {
    const p = show();
    expect(screen.getByRole("option", { name: "Opus 5.6" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Ältere Modelle")).toBeTruthy();
    const search = screen.getByRole("combobox");
    fireEvent.change(search, { target: { value: "son" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(search, { key: "Enter" });
    expect(p.onModel).toHaveBeenCalledWith("sonnet");
  });

  it("lets another provider lead, by its rail or found by a search", () => {
    const p = show({ others: [codex, { agent: "antigravity", models: null }] });
    expect(p.onOpen).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Antigravity" }));
    expect(screen.getByRole("status", { name: c.loadingModels })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Codex" }));
    fireEvent.click(screen.getByRole("option", { name: "GPT-6-Luna" }));
    expect(p.onAgent).toHaveBeenCalledWith("codex", "gpt-6-luna");
    cleanup();
    const q = show({ others: [codex] });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "luna" } });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(q.onAgent).toHaveBeenCalledWith("codex", "gpt-6-luna");
  });

  it("keeps program and model while the session works, and says so", () => {
    const p = show({ disabled: true });
    fireEvent.click(screen.getByRole("option", { name: "Sonnet 5.6" }));
    expect(p.onModel).not.toHaveBeenCalled();
    expect(screen.getByText(c.modelLocked)).toBeTruthy();
  });
});

describe("SpeedMenu", () => {
  const menu = (props: Partial<Parameters<typeof SpeedMenu>[0]> = {}) => {
    const onEffort = vi.fn(async () => {});
    const onFast = vi.fn(async () => {});
    const all = { id: "d1", agent: "claude" as const, working: false, session: null, effort: "high" as string | null, levels: LEVELS, fastSupported: true, onEffort, onFast, ...props };
    const view = render(<SpeedMenu {...all} />);
    return { onEffort, onFast, rerender: (next: Partial<typeof all>) => view.rerender(<SpeedMenu {...all} {...next} />) };
  };
  const choose = (speed: string) => {
    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitemradio", { name: new RegExp(`^${speed}×`) }));
  };

  it("lowers the effort by one step and brings it back", () => {
    const m = menu();
    choose("1.5");
    expect(m.onEffort).toHaveBeenLastCalledWith("medium");
    m.rerender({ effort: "medium" });
    expect(screen.getByRole("button").textContent).toBe("1.5×");
    choose("1");
    expect(m.onEffort).toHaveBeenLastCalledWith("high");
  });

  it("asks before Fast Mode, which costs credits", () => {
    const m = menu({ session: { id: "s1" } as Session });
    choose("2");
    expect(m.onFast).not.toHaveBeenCalled();
    expect(screen.getByText(c.fastConfirmTitle)).toBeTruthy();
  });

  it("counts from Claude's own default without a choice", () => {
    const m = menu({ effort: null });
    choose("1.5");
    expect(m.onEffort).toHaveBeenLastCalledWith("medium");
  });

  it("switches Fast Mode off while the session works, without touching the effort", () => {
    const m = menu({ session: { id: "s1", fastMode: true, fast: { state: "on", reason: null } } as Session, working: true });
    choose("1");
    expect(m.onFast).toHaveBeenCalledWith(false);
    expect(m.onEffort).not.toHaveBeenCalled();
  });

  it("knows the step below", () => {
    expect(lowerEffort(null, LEVELS)).toBeNull();
    expect(lowerEffort("low", LEVELS)).toBeNull();
    expect(lowerEffort("high", [])).toBeNull();
  });
});
