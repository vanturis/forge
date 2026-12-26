import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { Project } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

type RpcModule = typeof RpcModuleNs;

const callMock = vi.fn(async (method: string) => {
  switch (method) {
    case "devtools.get":
      return { env: "API_URL=http://localhost:4000\n", useEnv: true, database: { port: 54329, name: "app_test", envVar: "DATABASE_URL", withDevServer: false }, services: [{ id: "queue", name: "Queue", command: "php artisan queue:work", cwd: "", env: "", url: null, withDevServer: false }] };
    case "devserver.services":
      return [{ projectId: "app", service: "queue", serviceName: "Queue", status: "running", command: "php artisan queue:work", url: null, startedAt: null, exitCode: null, error: null, effectiveCommand: "php artisan queue:work" }];
    case "testdb.state":
      return { projectId: "app", status: "stopped", progress: null, version: "17", installed: true, initialized: true, url: "postgres://localhost:54329/app_test", startedAt: null, error: null };
    case "devtools.envFiles":
      return [];
    case "devserver.state":
      return { effectiveCommand: "pnpm dev" };
    default:
      return null;
  }
});
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<RpcModule>()), rpc: { call: (...a: [string]) => callMock(...a), subscribe: () => () => {} } }));
vi.mock("@/components/workspace/DevServer", () => ({ DevServerPanel: () => <div>Ausgabe des Dev-Servers</div>, hostOf: (url: string) => url, useDevActions: () => ({ start: async () => {}, stop: async () => {} }) }));

const { DevToolsTab } = await import("./DevToolsTab");
const { useUi } = await import("@/stores/ui");

const project = { id: "app", name: "App", path: "C:\\code\\app", parentId: null, devCommand: null } as Project;

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <DevToolsTab project={project} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe("further processes", () => {
  it("lists them with their state and adds one with any command", async () => {
    act(() => useUi.getState().setDevToolsSection("services"));
    show();
    expect(await screen.findByText("1 von 1 läuft")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Queue stoppen" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Prozess hinzufügen" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Speichern" });
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: "queue" } });
    fireEvent.change(within(dialog).getByLabelText("Befehl"), { target: { value: "docker compose up redis" } });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: "Redis Cache" } });
    fireEvent.click(save);
    await vi.waitFor(() => expect(callMock).toHaveBeenCalledWith("devtools.update", { projectId: "app", services: [expect.objectContaining({ id: "queue" }), { id: "redis-cache", name: "Redis Cache", command: "docker compose up redis", cwd: "", env: "", url: null, withDevServer: false }] }));
  });
});

describe("DevToolsTab", () => {
  it("shows the state of all three tools and one of them below", async () => {
    act(() => useUi.getState().setDevToolsSection("server"));
    show();
    const nav = screen.getByRole("navigation", { name: "Bereiche der Dev-Tools" });
    expect(["Dev-Server", "Test-.env", "Test-Datenbank"].map((name) => within(nav).getByRole("button", { name }).getAttribute("aria-current"))).toEqual(["page", null, null]);
    expect(await within(nav).findByText("1 Variable")).toBeTruthy();
    expect(within(nav).getByRole("switch", { name: "Test-.env verwenden" }).getAttribute("aria-checked")).toBe("true");
    expect(within(nav).getAllByRole("button", { name: "Starten" })).toHaveLength(2);
    expect(screen.getByText("Ausgabe des Dev-Servers")).toBeTruthy();
    expect(screen.queryByLabelText("Port der Test-Datenbank")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Test-Datenbank/ }));
    expect(await screen.findByLabelText("Port der Test-Datenbank")).toBeTruthy();
    expect(screen.queryByText("Ausgabe des Dev-Servers")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Test-\.env/ }));
    expect(await screen.findByText("API_URL")).toBeTruthy();
    expect(screen.queryByLabelText("Port der Test-Datenbank")).toBeNull();
  });

  it("opens at the section a chat card asks for", async () => {
    act(() => useUi.getState().openDevTools("database"));
    show();
    expect(useUi.getState().workspaceTab).toBe("devtools");
    expect(await screen.findByLabelText("Port der Test-Datenbank")).toBeTruthy();
  });
});
