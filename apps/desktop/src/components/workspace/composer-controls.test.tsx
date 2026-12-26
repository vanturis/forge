import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AgentId, Session } from "@forge/protocol";
import { t } from "@/i18n";
import { EffortSlider } from "./EffortSlider";
import { heatAt, sparkCount } from "./effort-embers";
import { ModelPicker } from "./ModelPicker";
import { FastModeDialog, FastModeRow, useFastMode } from "./FastMode";

const LEVELS: string[] = ["low", "medium", "high", "xhigh", "max"];
const c = t.chat.composer;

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

  it("only smoulders at the default", () => {
    const row = Array.from({ length: 60 }, (_, x) => heatAt(x, 0, 60, 30, 0, 0.45));
    expect(Math.max(...row)).toBeLessThanOrEqual(4);
    expect(Math.max(...row)).toBeGreaterThan(0);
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

describe("Fast Mode", () => {
  const show = (session: Partial<Session> | null, supported = true, agent: AgentId = "claude") => {
    const onFast = vi.fn(async () => {});
    const Host = () => {
      const fast = useFastMode(agent, session as Session | null, supported, onFast);
      return fast && (
        <>
          <FastModeRow fast={fast} />
          <FastModeDialog fast={fast} />
        </>
      );
    };
    render(<Host />);
    return onFast;
  };

  it("asks before it goes on, because it costs credits", () => {
    const onFast = show({ id: "s1" });
    fireEvent.click(screen.getByRole("switch", { name: c.fast }));
    expect(onFast).not.toHaveBeenCalled();
    expect(screen.getByText(c.fastConfirmTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: c.fastConfirm }));
    expect(onFast).toHaveBeenCalledWith(true);
  });

  it("goes off without a question", () => {
    const onFast = show({ id: "s1", fastMode: true, fast: { state: "on", reason: null } });
    fireEvent.click(screen.getByRole("switch", { name: c.fast }));
    expect(onFast).toHaveBeenCalledWith(false);
  });

  it("says why it cannot be chosen, and is missing where the program has none", () => {
    show(null);
    expect(screen.getByText(c.fastNoSession)).toBeTruthy();
    cleanup();
    show({ id: "s1" }, false);
    expect(screen.getByText(c.fastNoModel)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("switch").disabled).toBe(true);
    cleanup();
    show({ id: "s1" }, true, "antigravity");
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
