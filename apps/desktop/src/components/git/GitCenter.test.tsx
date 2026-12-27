import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { CommitInfo, GitStatus, Project } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

type RpcModule = typeof RpcModuleNs;

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<RpcModule>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { GitCenter } = await import("./GitCenter");
const { useUi } = await import("@/stores/ui");

const status: GitStatus = {
  summary: { isRepo: true, branch: "main", detached: false, ahead: 0, behind: 0, upstream: null, changedCount: 0, conflicted: false, remoteUrl: null },
  files: [],
};

const commit = (hash: string, subject: string, parents: string[], refs: string[] = []): CommitInfo => ({
  hash: hash.padEnd(40, "0"),
  shortHash: hash.slice(0, 7),
  author: "Tjorven",
  authorEmail: "t@example.org",
  avatarUrl: null,
  date: new Date().toISOString(),
  subject,
  parents: parents.map((p) => p.padEnd(40, "0")),
  refs,
});
const log = [commit("bbbbbbb", "Screenshots: Druck-Taste", ["aaaaaaa"], ["HEAD -> main", "tag: v0.1.68"]), commit("aaaaaaa", "Erster Stand", [])];

const project: Project = {
  id: "p1",
  name: "Demo",
  path: "C:\\demo",
  favorite: false,
  tags: [],
  technologies: [],
  profile: "balanced",
  defaultModel: null,
  defaultEffort: null,
  createdAt: "2026-10-10T00:00:00Z",
  lastOpenedAt: null,
  testCommand: null,
  devCommand: null,
  parentId: null,
  gitEnabled: true,
  agentsEnabled: true, knowledgeEnabled: true,
  group: null,
  exists: true,
};

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <GitCenter project={project} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
  callMock.mockReset();
  callMock.mockImplementation(async (method: string, params: { commit?: string; path?: string }) => {
    if (method === "git.status") return status;
    if (method === "git.log") return log;
    if (method === "git.authorAvatars") return {};
    if (method === "git.branches") return [{ name: "main", current: true, upstream: null }];
    if (method === "git.commitFiles")
      return {
        hash: params.commit,
        body: params.commit?.startsWith("b") ? "Mit Beschreibung." : "",
        truncated: false,
        files: [{ path: params.commit?.startsWith("b") ? "src/shot.rs" : "README.md", origPath: null, kind: "modified", additions: 3, deletions: 1, binary: false }],
      };
    if (method === "git.commitDiff") return { path: params.path, binary: false, additions: 3, deletions: 1, lines: [], truncated: false };
    throw new Error("unexpected " + method);
  });
});

describe("GitCenter", () => {
  it("shows the checked-out commit with its files and diff before anything is chosen", async () => {
    setup();
    expect(await screen.findByRole("heading", { name: "Screenshots: Druck-Taste" })).toBeTruthy();
    expect(await screen.findByText("Mit Beschreibung.")).toBeTruthy();
    expect(await screen.findByText("1 Datei geändert")).toBeTruthy();
    expect(callMock).toHaveBeenCalledWith("git.commitDiff", expect.objectContaining({ commit: "b".repeat(7).padEnd(40, "0"), path: "src/shot.rs" }));
  });

  it("switches the right side to a commit clicked in the history", async () => {
    setup();
    fireEvent.click(await screen.findByText("Erster Stand"));
    expect(await screen.findByRole("heading", { name: "Erster Stand" })).toBeTruthy();
    expect((await screen.findAllByText("README.md")).length).toBeGreaterThan(0);
  });

  it("selects a commit asked for by the search", async () => {
    setup();
    await screen.findByRole("heading", { name: "Screenshots: Druck-Taste" });
    act(() => useUi.getState().openCommit("p1", "a".repeat(7).padEnd(40, "0")));
    expect(await screen.findByRole("heading", { name: "Erster Stand" })).toBeTruthy();
    expect(useUi.getState().commitRequest).toBeNull();
  });

  it("opens with the open changes, shows the first one's diff and does not jump away later", async () => {
    const file = (path: string) => ({ path, origPath: null, kind: "modified" as const, staged: false, unstaged: true });
    const base = callMock.getMockImplementation()!;
    callMock.mockImplementation(async (method: string, params: { path?: string }) => {
      if (method === "git.status") return { summary: { ...status.summary, changedCount: 2 }, files: [file("src/a.ts"), file("src/b.ts")] };
      if (method === "git.diff") return { path: params.path, binary: false, additions: 1, deletions: 0, lines: [], truncated: false };
      return base(method, params);
    });
    setup();
    const tab = await screen.findByRole("tab", { name: /Änderungen/, selected: true });
    expect(tab.textContent).toContain("2");
    await vi.waitFor(() => expect(callMock).toHaveBeenCalledWith("git.diff", expect.objectContaining({ path: "src/a.ts" })));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Verlauf" }), { button: 0 });
    expect(await screen.findByRole("heading", { name: "Screenshots: Druck-Taste" })).toBeTruthy();
  });

  it.each([
    [{ remoteUrl: null }, "Veröffentlichen", "Nur auf diesem Rechner"],
    [{ ahead: 2, behind: 1 }, "Push2", "2 Commits nicht gepusht, 1 neuer Commit auf origin"],
    [{ behind: 1 }, "Pull1", "1 neuer Commit auf origin"],
    [{ upstream: null }, "Push", "Branch noch nicht auf origin"],
    [{}, "Abrufen", "Auf dem Stand von origin"],
  ])("offers the next step with origin: %j", async (over, button, state) => {
    const base = callMock.getMockImplementation()!;
    callMock.mockImplementation(async (method: string, params: object) =>
      method === "git.status" ? { ...status, summary: { ...status.summary, remoteUrl: "https://example.org/x.git", upstream: "origin/main", ...over } } : base(method, params),
    );
    setup();
    expect(await screen.findByText(state)).toBeTruthy();
    expect(screen.getAllByRole("button").some((b) => b.textContent?.replace(/\s/g, "") === button)).toBe(true);
  });

  it("hands failed checks of the pull request to a session", async () => {
    const base = callMock.getMockImplementation()!;
    callMock.mockImplementation(async (method: string, params: object) => {
      if (method === "git.status") return { ...status, summary: { ...status.summary, branch: "feature/csv", remoteUrl: "https://github.com/me/shop.git", upstream: "origin/feature/csv" } };
      if (method === "github.account") return { login: "me", id: 1, name: null, avatarUrl: null, profileUrl: "" };
      if (method === "github.pr") return { number: 12, title: "CSV", state: "OPEN", url: "https://github.com/me/shop/pull/12", draft: false, reviewDecision: null, base: "main", head: "feature/csv", checks: { total: 3, failed: 2, pending: 0 } };
      if (method === "github.fixChecks") return { session: { id: "s9", projectId: "p1" } };
      return base(method, params);
    });
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Beheben" }));
    await vi.waitFor(() => expect(callMock).toHaveBeenCalledWith("github.fixChecks", { projectId: "p1" }));
    await vi.waitFor(() => expect(useUi.getState().activeSession.p1).toBe("s9"));
  });

  it("lists tags of the loaded history", async () => {
    setup();
    await screen.findByRole("heading", { name: "Screenshots: Druck-Taste" });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Branches" }), { button: 0 });
    expect(await screen.findByText("v0.1.68", { selector: "span.font-medium" })).toBeTruthy();
  });
});
