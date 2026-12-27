import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { Settings } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";
import { useUi } from "@/stores/ui";

type RpcModule = typeof RpcModuleNs;

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<RpcModule>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { BackupPage } = await import("./pages/BackupPage");

let account: { login: string } | null = null;
const backup = (id: string, createdAt: string) => ({ id, createdAt, reason: "start", appVersion: "2.0.0", size: 1, parts: [{ part: "settings", label: "30 Einstellungen" }, { part: "projects", label: "3 Projekte" }] });
const sync = { enabled: true, phase: "idle", account: "me", repo: "me/forge-data", lastSyncAt: "2026-12-27T10:00:00Z", error: null, remote: { updatedAt: "2026-12-27T10:00:00Z", device: "PC-B" }, available: [], localOnly: [], hasKey: true, pending: false };

beforeEach(() => {
  account = null;
  callMock.mockReset();
  callMock.mockImplementation(async (method: string) => {
    if (method === "backup.list") return [backup("b2", "2026-12-26T09:00:00Z"), backup("b1", "2026-12-20T09:00:00Z")];
    if (method === "sync.status") return sync;
    if (method === "sync.versions") return [{ sha: "v2", date: "2026-12-27T10:00:00Z", device: "PC-B" }, { sha: "v1", date: "2026-12-24T10:00:00Z", device: "PC-A" }];
    if (method === "github.account") return account;
    if (method === "backup.restore") return { restored: ["settings"], safety: null, notes: [] };
    if (method === "sync.restoreVersion") return { restored: ["settings"], notes: [] };
    return null;
  });
});
afterEach(cleanup);

function show(syncEnabled: boolean) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <BackupPage s={{ syncEnabled, defaultProjectDir: null } as Settings} save={async () => true} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const rows = () => screen.getAllByRole("button", { name: "Zurückholen" }).map((b) => b.parentElement!);

describe("backup and sync", () => {
  it("works without GitHub: only the backups of this PC, and the way to sign in", async () => {
    show(false);
    await screen.findAllByText("Dieser PC");
    expect(rows()).toHaveLength(2);
    expect(callMock).not.toHaveBeenCalledWith("sync.versions", expect.anything());
    fireEvent.click(await screen.findByRole("button", { name: "Bei GitHub anmelden" }));
    expect(useUi.getState()).toMatchObject({ settingsOpen: true, settingsSection: "github" });
  });

  it("lists backups and the states on GitHub together, newest first, and restores each from where it is", async () => {
    account = { login: "me" };
    show(true);
    await screen.findAllByText("GitHub");
    const list = rows();
    expect(list.map((r) => (within(r).queryByText("Dieser PC") ? "pc" : "github"))).toEqual(["github", "pc", "github"]);
    // The rest waits behind a click.
    expect(screen.getByRole("button", { name: "Ältere anzeigen (1)" })).toBeTruthy();
    // The newest state on GitHub is what this PC has.
    expect(within(list[0]!).getByRole("button", { name: "Zurückholen" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(within(list[1]!).getByRole("button", { name: "Zurückholen" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Zurückholen" }));
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("backup.restore", { id: "b2", parts: ["settings", "projects"] }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(within(rows()[2]!).getByRole("button", { name: "Zurückholen" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Zurückholen" }));
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("sync.restoreVersion", { sha: "v1", parts: ["settings", "projects", "claude", "git"] }));
  });
});
