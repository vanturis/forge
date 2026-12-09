import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { ProjectWithStatus, UntrackedFolder } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<typeof RpcModuleNs>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { MissingFoldersBanner, UntrackedFolders } = await import("./UntrackedFolders");
const { useUi } = await import("@/stores/ui");

const calls = (method: string) => callMock.mock.calls.filter(([m]) => m === method).map(([, p]) => p as Record<string, unknown>);

const folder = (over: Partial<UntrackedFolder>): UntrackedFolder => ({ name: "x", path: `D:\\Coding\\${over.name ?? "x"}`, group: null, hasGit: false, missingProject: null, ...over });
let folders: UntrackedFolder[] = [];
let hidden: UntrackedFolder[] = [];
let root: string | null = "D:\\Coding";

function setup(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  useUi.setState({ collapsedProjectGroups: [] });
  root = "D:\\Coding";
  folders = [folder({ name: "neu" }), folder({ name: "crm", path: "D:\\Coding\\Kunde A\\crm", group: "Kunde A", hasGit: true })];
  hidden = [folder({ name: "alt" })];
  callMock.mockReset();
  callMock.mockImplementation(async (method: string, params: Record<string, unknown>) => {
    if (method === "projects.untracked") return { root, folders, hidden };
    if (method === "projects.import") return { id: "p1", name: String(params.path).split("\\").pop() };
    if (method === "projects.hideFolder") return { ok: true };
    if (method === "projects.relocate") return { id: params.projectId, name: "shop" };
    if (method === "projects.list") return [];
    throw new Error("unexpected " + method);
  });
});

describe("UntrackedFolders", () => {
  it("lists the folders with their group and adds one as project in its group", async () => {
    setup(<UntrackedFolders hide={false} />);
    expect(await screen.findByText("neu")).toBeTruthy();
    expect(screen.getByText("Kunde A")).toBeTruthy();
    expect(screen.getByText("2 Ordner")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Als Projekt hinzufügen" })[1]!);
    await waitFor(() => expect(calls("projects.import")).toEqual([{ path: "D:\\Coding\\Kunde A\\crm", gitEnabled: true, group: "Kunde A" }]));
  });

  it("hides a folder and shows the hidden ones again on request", async () => {
    setup(<UntrackedFolders hide={false} />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Ausblenden" }))[0]!);
    await waitFor(() => expect(calls("projects.hideFolder")).toEqual([{ path: "D:\\Coding\\neu", hidden: true }]));
    fireEvent.click(screen.getByRole("button", { name: "1 ausgeblendet anzeigen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Einblenden" }));
    await waitFor(() => expect(calls("projects.hideFolder")).toContainEqual({ path: "D:\\Coding\\alt", hidden: false }));
  });

  it("takes a folder over for the missing project it probably belongs to", async () => {
    folders = [folder({ name: "shop", missingProject: { id: "shop-id", name: "shop" } })];
    setup(<UntrackedFolders hide={false} />);
    expect(await screen.findByText("Vermutlich der Ordner von shop")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Für shop übernehmen" }));
    await waitFor(() => expect(calls("projects.relocate")).toEqual([{ projectId: "shop-id", path: "D:\\Coding\\shop" }]));
  });

  it("shows nothing without a folder for new projects", async () => {
    root = null;
    folders = [];
    hidden = [];
    setup(<UntrackedFolders hide={false} />);
    // While loading the section stands as a placeholder; without a folder it goes.
    await waitFor(() => expect(screen.queryByText("Nicht erfasst")).toBeNull());
    expect(calls("projects.untracked")).toHaveLength(1);
  });
});

describe("MissingFoldersBanner", () => {
  it("applies all folders found for missing projects at once", async () => {
    folders = [folder({ name: "shop", missingProject: { id: "shop-id", name: "shop" } }), folder({ name: "neu" })];
    const roots = [{ id: "shop-id", name: "shop", exists: false, path: "C:\\Alt\\shop" }, { id: "ok", name: "ok", exists: true }] as ProjectWithStatus[];
    setup(<MissingFoldersBanner roots={roots} onShow={() => {}} />);
    expect(await screen.findByText("Bei einem Projekt fehlt der Ordner.")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Gefundenen Ordner übernehmen" }));
    await waitFor(() => expect(calls("projects.relocate")).toEqual([{ projectId: "shop-id", path: "D:\\Coding\\shop" }]));
  });
});
