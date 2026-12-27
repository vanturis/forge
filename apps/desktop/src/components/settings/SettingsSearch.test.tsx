import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Settings } from "@forge/protocol";
import { SETTINGS_SECTIONS } from "@/stores/ui";
import { SECTIONS, SETTINGS_GROUPS } from "./sections";
import { findSettings, SettingsSearchResults } from "./SettingsSearch";
import { togglePatch } from "./settings-index";

afterEach(cleanup);

describe("search on the settings page", () => {
  it("finds settings by name, by other words for them and by section", () => {
    const ids = (q: string) => findSettings(q, SECTIONS).map((h) => h.id);
    expect(ids("limit")).toContain("toggle-limitWarnings");
    expect(ids("sound")).toContain("toggle-sounds");
    expect(ids("autor commit")).toContain("option-git-identity");
    expect(ids("abgleich andere pc")).toContain("toggle-syncEnabled");
    expect(ids("  ")).toEqual([]);
  });

  it("switches in the list and leads to the section", () => {
    const onToggle = vi.fn();
    const onOpen = vi.fn();
    const settings = Object.fromEntries(findSettings("limit", SECTIONS).flatMap((h) => (h.toggle ? [[h.toggle, true]] : []))) as unknown as Settings;
    render(<SettingsSearchResults query="limit" sections={SECTIONS} settings={settings} onToggle={onToggle} onOpen={onOpen} />);
    fireEvent.click(screen.getAllByRole("switch")[0]!);
    expect(onToggle).toHaveBeenCalledWith(expect.any(String), false);
    fireEvent.click(screen.getAllByRole("button")[0]!);
    expect(onOpen).toHaveBeenCalledWith("usage");
  });

  it("has every section exactly once in the menu", () => {
    expect(SETTINGS_GROUPS.flatMap((g) => g.sections)).toEqual([...SETTINGS_SECTIONS]);
  });

  it("says so when nothing fits", () => {
    render(<SettingsSearchResults query="quitsch" sections={SECTIONS} settings={{} as Settings} onToggle={() => {}} onOpen={() => {}} />);
    expect(screen.getByText("Keine Einstellung zu „quitsch“")).toBeTruthy();
  });

  it("answers the later question along with the switch", () => {
    expect(togglePatch("usageStats", false)).toEqual({ usageStats: false, usageStatsAsked: true });
    expect(togglePatch("sounds", true)).toEqual({ sounds: true });
  });
});
