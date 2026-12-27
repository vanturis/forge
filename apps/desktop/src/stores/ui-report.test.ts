import { beforeEach, describe, expect, it } from "vitest";
import { useUi } from "./ui";

describe("daily report in the usage settings", () => {
  beforeEach(() => useUi.setState({ settingsOpen: false, settingsSection: "general", usageTab: "limits", reportProjectId: null }));

  it("opens on its tab, for one project or all", () => {
    useUi.getState().openReport("shop");
    expect(useUi.getState()).toMatchObject({ settingsOpen: true, settingsSection: "usage", usageTab: "report", reportProjectId: "shop" });
    useUi.getState().openReport(null);
    expect(useUi.getState().reportProjectId).toBeNull();
  });

  it("shows plans and limits when the usage is opened as such", () => {
    useUi.getState().openReport(null);
    useUi.getState().openSettings("usage");
    expect(useUi.getState()).toMatchObject({ settingsSection: "usage", usageTab: "limits" });
  });
});
