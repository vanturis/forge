import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { FolderMove } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<typeof RpcModuleNs>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { ProjectGroupDialogs, setProjectGroup } = await import("./ProjectGroupDialogs");
const { sortGroupFolders } = await import("./ProjectFolderDialogs");
const { useProjectFolderDialogs } = await import("@/stores/project-folders");
const { useProjectGroupDialogs } = await import("@/stores/project-groups");

const calls = (method: string) => callMock.mock.calls.filter(([m]) => m === method).map(([, p]) => p as Record<string, unknown>);

let moves: FolderMove[] = [];
let groupInfo = { path: null as string | null, exists: false, moves: [] as FolderMove[] };
let qc: QueryClient;

function setup() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <ProjectGroupDialogs />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const move = (over: Partial<FolderMove> = {}): FolderMove => ({ projectId: "shop", name: "shop", from: "D:\\Coding\\shop", to: "D:\\Coding\\Kunde A\\shop", blocker: null, ...over });

afterEach(() => {
  cleanup();
  useProjectFolderDialogs.setState({ ask: null, relocate: null });
  useProjectGroupDialogs.getState().close();
});
beforeEach(() => {
  moves = [];
  groupInfo = { path: null, exists: false, moves: [] };
  callMock.mockReset();
  callMock.mockImplementation(async (method: string, params: Record<string, unknown>) => {
    if (method === "projects.folderPlan") return { root: "D:\\Coding", moves };
    if (method === "projects.sortFoldersPlan") return { root: "D:\\Coding", moves };
    if (method === "projects.sortFolders") return { moved: (params.projectIds as string[]).length, failed: [] };
    if (method === "projects.update") return { id: params.projectId, name: "shop", group: params.group };
    if (method === "projects.list") return [{ id: "shop", name: "shop", group: "Alt", parentId: null, exists: true }];
    if (method === "projects.groupFolderInfo") return groupInfo;
    if (method === "projects.renameGroup") return { count: 1, note: null };
    if (method === "projects.untracked") return { root: "D:\\Coding", folders: [{ name: "shop", path: "D:\\Coding\\shop", group: null, hasGit: true, missingProject: { id: "shop", name: "shop" } }], hidden: [] };
    if (method === "projects.relocate") return { id: params.projectId, name: "shop", path: params.path, exists: true };
    throw new Error("unexpected " + method);
  });
});

describe("moving folders with the group", () => {
  it("changes the group without asking when no folder would move", async () => {
    setup();
    expect(await setProjectGroup(qc, { id: "shop", name: "shop" }, "Kunde A")).toBe(true);
    expect(calls("projects.update")).toEqual([{ projectId: "shop", group: "Kunde A" }]);
  });

  it("asks first and moves the folder on Verschieben", async () => {
    moves = [move()];
    setup();
    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = setProjectGroup(qc, { id: "shop", name: "shop" }, "Kunde A");
    });
    expect(await screen.findByText("Ordner mit verschieben?")).toBeTruthy();
    expect(screen.getByText("D:\\Coding\\Kunde A\\shop")).toBeTruthy();
    expect(calls("projects.update")).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Verschieben" }));
    expect(await done).toBe(true);
    expect(calls("projects.update")).toEqual([{ projectId: "shop", group: "Kunde A", moveFolder: true }]);
  });

  it("only changes the group on Nur Gruppe ändern, and nothing on Abbrechen", async () => {
    moves = [move()];
    setup();
    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = setProjectGroup(qc, { id: "shop", name: "shop" }, "Kunde A");
    });
    fireEvent.click(await screen.findByRole("button", { name: "Nur Gruppe ändern" }));
    expect(await done).toBe(true);
    expect(calls("projects.update")).toEqual([{ projectId: "shop", group: "Kunde A" }]);

    act(() => {
      done = setProjectGroup(qc, { id: "shop", name: "shop" }, "Kunde B");
    });
    fireEvent.click(await screen.findByRole("button", { name: "Abbrechen" }));
    expect(await done).toBe(false);
    expect(calls("projects.update")).toHaveLength(1);
  });

  it("shows why a folder cannot move and keeps it in place", async () => {
    moves = [move({ blocker: "In shop läuft noch eine Sitzung." })];
    setup();
    let done: Promise<boolean> = Promise.resolve(false);
    act(() => {
      done = setProjectGroup(qc, { id: "shop", name: "shop" }, "Kunde A");
    });
    expect(await screen.findByText("In shop läuft noch eine Sitzung.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Verschieben" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Nur Gruppe ändern" }));
    expect(await done).toBe(true);
    expect(calls("projects.update")).toEqual([{ projectId: "shop", group: "Kunde A" }]);
  });

  it("renames the group folder with the group unless switched off", async () => {
    groupInfo = { path: "D:\\Coding\\Alt", exists: true, moves: [move({ from: "D:\\Coding\\Alt\\shop", to: "D:\\Coding\\shop" })] };
    setup();
    act(() => useProjectGroupDialogs.getState().openRename("Alt"));
    const toggle = await screen.findByRole("checkbox", { name: "Gruppenordner mit umbenennen" });
    fireEvent.change(screen.getByDisplayValue("Alt"), { target: { value: "Neu" } });
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() => expect(calls("projects.renameGroup")).toEqual([{ from: "Alt", to: "Neu", moveFolders: true }]));

    act(() => useProjectGroupDialogs.getState().openRename("Alt"));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Gruppenordner mit umbenennen" }));
    fireEvent.change(screen.getByDisplayValue("Alt"), { target: { value: "Neu" } });
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() => expect(calls("projects.renameGroup")).toHaveLength(2));
    expect(calls("projects.renameGroup")[1]).toEqual({ from: "Alt", to: "Neu", moveFolders: false });
    expect(toggle).toBeTruthy();
  });
});

describe("sorting folders into their group folders", () => {
  it("asks with the list and moves only the folders that are free", async () => {
    moves = [move(), move({ projectId: "api", name: "api", from: "D:\\Coding\\api", to: "D:\\Coding\\Kunde A\\api", blocker: "In api läuft noch eine Sitzung." })];
    setup();
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = sortGroupFolders(qc, null);
    });
    expect(await screen.findByText("2 Ordner einsortieren?")).toBeTruthy();
    // Only moving or not: the group stays as it is anyway.
    expect(screen.queryByRole("button", { name: "Nur Gruppe ändern" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Verschieben" }));
    await done;
    expect(calls("projects.sortFoldersPlan")).toEqual([{ group: null }]);
    expect(calls("projects.sortFolders")).toEqual([{ projectIds: ["shop"] }]);
  });

  it("moves nothing when cancelled or when nothing is left to sort", async () => {
    setup();
    await sortGroupFolders(qc, "Kunde A");
    expect(calls("projects.sortFolders")).toEqual([]);
    moves = [move()];
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = sortGroupFolders(qc, "Kunde A");
    });
    fireEvent.click(await screen.findByRole("button", { name: "Abbrechen" }));
    await done;
    expect(calls("projects.sortFolders")).toEqual([]);
  });
});

describe("setting a missing folder", () => {
  it("offers the folder found with the same name and applies it", async () => {
    setup();
    act(() => useProjectFolderDialogs.getState().openRelocate({ id: "shop", name: "shop", path: "C:\\Alt\\shop" }));
    expect(await screen.findByText("Ordner für shop festlegen")).toBeTruthy();
    const found = await screen.findByRole("button", { name: "D:\\Coding\\shop" });
    expect(found.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Übernehmen" }));
    await waitFor(() => expect(calls("projects.relocate")).toEqual([{ projectId: "shop", path: "D:\\Coding\\shop" }]));
    await waitFor(() => expect(useProjectFolderDialogs.getState().relocate).toBeNull());
  });
});
