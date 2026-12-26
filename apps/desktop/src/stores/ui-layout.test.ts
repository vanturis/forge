import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUi } from "./ui";

let inChatWindow = false;
vi.mock("@/lib/chat-windows", () => ({ isChatWindow: () => inChatWindow }));

const saved = () => JSON.parse(localStorage.getItem("forge.ui")!) as Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
  inChatWindow = false;
  useUi.setState({ view: "workspace", activeProjectId: "p1", workspaceTab: "chat", selectedFile: {} });
});

describe("layout of the workspace", () => {
  it("opens the area a file belongs to", () => {
    useUi.getState().openFile("p1", "src/app.ts");
    expect(useUi.getState()).toMatchObject({ workspaceTab: "files", selectedFile: { p1: "src/app.ts" } });
  });

  it("is not saved from a chat window, which would overwrite the main window's layout", () => {
    useUi.getState().setWorkspaceTab("git");
    expect(saved()).toMatchObject({ activeProjectId: "p1" });
    inChatWindow = true;
    useUi.getState().openProject("p2");
    expect(saved()).toMatchObject({ activeProjectId: "p1" });
  });
});
