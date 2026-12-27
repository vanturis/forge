import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ProviderRun, SessionEventBody } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";
import type { ChatItem } from "./chat-items";

type RpcModule = typeof RpcModuleNs;
type ToolItem = Extract<ChatItem, { kind: "tool" }>;

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<RpcModule>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { ToolCard } = await import("./ToolCard");
const { useUi } = await import("@/stores/ui");
const { ItemView } = await import("./ChatItemView");

let n = 0;
function tool(name: string, input: Record<string, unknown>, result: { text: string; isError?: boolean } | null, extra: Partial<ToolItem> = {}): ToolItem {
  const id = `t${++n}`;
  const res: Extract<SessionEventBody, { type: "tool.result" }> | null = result
    ? { type: "tool.result", toolUseId: id, isError: result.isError ?? false, content: { text: result.text, truncated: false } }
    : null;
  return { kind: "tool", key: id, ts: "2026-10-11T10:00:00.000Z", use: { type: "tool.use", toolUseId: id, name, input, parentToolUseId: null }, result: res, approval: null, blocked: null, todos: null, superseded: false, ...extra };
}

function show(item: ToolItem, live = false) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToolCard item={item} sessionId="s1" sessionLive={live} projectDir="C:\p1" />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe("ToolCard", () => {
  it("shows the call as one line with status and the first lines of the output", () => {
    show(tool("Bash", { command: "pnpm test" }, { text: "1\n2\n3\n4\n5\n6" }));
    expect(screen.getByText("Bash")).toBeTruthy();
    expect(screen.getByText("pnpm test")).toBeTruthy();
    expect(screen.getByRole("img", { name: "erfolgreich" })).toBeTruthy();
    expect(screen.getByText("1 2 3 4", { normalizer: (s) => s.replace(/\s+/g, " ").trim() })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+2 Zeilen" }));
    expect(screen.getByText(/^1\s+2\s+3\s+4\s+5\s+6$/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Weniger anzeigen" })).toBeTruthy();
  });

  it("shows an image Claude read right in the chat, from the subagent's transcript for a subagent's call", async () => {
    callMock.mockImplementation((method: string) => (method === "sessions.toolImages" ? Promise.resolve([{ mediaType: "image/png", base64: "UE5H" }]) : new Promise(() => {})));
    const item = tool("Read", { file_path: "C:\\p1\\shot.png" }, { text: "[Bild]" });
    show({ ...item, use: { ...item.use, parentToolUseId: "agent1" } });
    expect(callMock).toHaveBeenCalledWith("sessions.toolImages", { sessionId: "s1", toolUseId: item.use.toolUseId, agentToolUseId: "agent1" });
    expect(((await screen.findByAltText("Bild aus dem Tool-Ergebnis")) as HTMLImageElement).src).toMatch(/^blob:/);
    expect(screen.queryByText(/Zeile/)).toBeNull();
    callMock.mockReset();
  });

  it("tells a refusal by auto mode apart from FORGE's blocklist", () => {
    const blocked = (by: "auto" | undefined, message: string) => ({ type: "policy.blocked" as const, toolUseId: null, toolName: "Bash", rule: by ? "auto-mode" : "git-force-push", message, ...(by ? { by } : {}) });
    show(tool("Bash", { command: "git push" }, { text: "denied", isError: true }, { blocked: blocked("auto", "Auto Mode hat die Aktion abgelehnt: Destructive") }));
    expect(screen.getByText("Auto Mode hat die Aktion abgelehnt: Destructive")).toBeTruthy();
    expect(screen.queryByText(/FORGE-Policy/)).toBeNull();
    cleanup();
    show(tool("Bash", { command: "git push" }, { text: "denied", isError: true }, { blocked: blocked(undefined, "Force-Push ist gesperrt.") }));
    expect(screen.getByText(/Von der FORGE-Policy blockiert/)).toBeTruthy();
  });

  it("switches off the rule that blocked a call, and back on", async () => {
    let disabledPolicyRules = ["git-branch-delete"];
    callMock.mockImplementation(async (method: string, patch: { disabledPolicyRules?: string[] }) => {
      if (method === "settings.update") disabledPolicyRules = patch.disabledPolicyRules!;
      return { disabledPolicyRules };
    });
    const blocked = (rule: string, by?: "auto") => ({ type: "policy.blocked" as const, toolUseId: null, toolName: "Bash", rule, message: "Gesperrt.", ...(by ? { by } : {}) });
    show(tool("Bash", { command: "git reset --hard" }, { text: "denied", isError: true }, { blocked: blocked("git-reset-hard") }));
    fireEvent.click(await screen.findByRole("button", { name: "Regel ausschalten" }));
    fireEvent.click(await screen.findByRole("button", { name: "Regel wieder einschalten" }));
    await screen.findByRole("button", { name: "Regel ausschalten" });
    const saved = callMock.mock.calls.filter(([m]) => m === "settings.update").map(([, p]) => (p as { disabledPolicyRules: string[] }).disabledPolicyRules);
    expect(saved).toEqual([["git-branch-delete", "git-reset-hard"], ["git-branch-delete"]]);
    cleanup();

    // No rule of the blocklist: nothing to switch.
    show(tool("Bash", { command: "x" }, { text: "denied", isError: true }, { blocked: blocked("auto-mode", "auto") }));
    show(tool("Bash", { command: "y" }, { text: "denied", isError: true }, { blocked: blocked("dev-server") }));
    await waitFor(() => expect(screen.getAllByText(/Gesperrt/)).toHaveLength(2));
    expect(screen.queryByRole("button", { name: "Regel ausschalten" })).toBeNull();
    callMock.mockReset();
  });

  it("counts the lines of a Read instead of showing the file", () => {
    show(tool("Read", { file_path: "C:\\p1\\README.md" }, { text: "     1\t# Titel\n     2\tText\n     3\tMehr" }));
    expect(screen.getByText("README.md")).toBeTruthy();
    expect(screen.getByText("(3 Zeilen)")).toBeTruthy();
    expect(screen.queryByText(/Titel/)).toBeNull();
  });

  it("shows an edit as a compact diff with its counts", () => {
    show(tool("Edit", { file_path: "src/app.ts", old_string: "const a = 1;", new_string: "const a = 2;" }, { text: "ok" }));
    expect(screen.getByText("+1")).toBeTruthy();
    expect(screen.getByText("-1")).toBeTruthy();
    expect(screen.getByText("const a = 1;")).toBeTruthy();
    expect(screen.getByText("const a = 2;")).toBeTruthy();
  });

  it("marks errors, running calls and opens the details on click", () => {
    show(tool("Bash", { command: "exit 1" }, { text: "kaputt", isError: true }));
    expect(screen.getByRole("img", { name: "Fehler" })).toBeTruthy();
    expect(screen.getByText("kaputt")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { expanded: false, name: /Bash/ }));
    expect(screen.getByText("Eingabe")).toBeTruthy();
    cleanup();
    show(tool("Grep", { pattern: "foo" }, null), true);
    expect(screen.getByRole("img", { name: "läuft" })).toBeTruthy();
  });

  it("renders an active todo list as a checklist", () => {
    show(
      tool("TodoWrite", {}, null, {
        todos: [
          { content: "A", status: "completed" },
          { content: "B", status: "in_progress", activeForm: "Mache B" },
          { content: "C", status: "pending" },
        ],
      }),
    );
    expect(screen.getByText("1/3 erledigt")).toBeTruthy();
    expect(screen.getByText("Mache B")).toBeTruthy();
    expect(screen.getByRole("img", { name: "erledigt" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "offen" })).toBeTruthy();
  });
});

describe("MCP calls in the chat", () => {
  const box = () => document.querySelector("[data-mcp-highlight]")?.getAttribute("data-mcp-highlight") ?? null;

  it("marks calls to the user's servers, with their output behind a click", () => {
    show(tool("mcp__coolify__list_deployments", { uuid: "yls6" }, { text: "{}" }));
    expect(box()).toBe("mcp");
    expect(screen.getByText("MCP")).toBeTruthy();
    expect(screen.getByText("coolify")).toBeTruthy();
    expect(screen.queryByText("{}")).toBeNull();
    expect(screen.getByRole("img", { name: "erfolgreich" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "coolify: list_deployments yls6" }));
    expect(screen.getByText("Eingabe")).toBeTruthy();
    expect(screen.getByText("{}")).toBeTruthy();
    cleanup();
    show(tool("mcp__coolify__deploy", {}, { text: "kaputt", isError: true }));
    expect(box()).toBe("danger");
  });

  it("leaves FORGE's own tools and Claude's steps as they are", () => {
    show(tool("mcp__forge__knowledge_read", { id: "a" }, { text: "x" }));
    show(tool("Bash", { command: "ls" }, { text: "x" }));
    expect(box()).toBeNull();
  });
});

describe("FORGE notices in the chat", () => {
  it("highlights an auto-commit like the FORGE tool cards, other notices stay plain", () => {
    const notice = (icon: "commit" | "compact", title: string): ChatItem => ({
      kind: "notice",
      key: `n-${icon}`,
      ts: "2026-10-11T10:00:00.000Z",
      text: title,
      tone: "success",
      card: { title, ref: icon === "commit" ? "6398370" : null, detail: "2 Datei(en)", icon },
    });
    const { container } = render(<ItemView item={notice("commit", "Auto-Commit")} sessionId="s1" live={false} projectDir="C:\p1" />);
    expect(screen.getByText("FORGE")).toBeTruthy();
    expect(container.querySelector("[data-forge-highlight]")).toBeTruthy();
    cleanup();
    const plain = render(<ItemView item={notice("compact", "Kontext komprimiert")} sessionId="s1" live={false} projectDir="C:\p1" />);
    expect(screen.queryByText("FORGE")).toBeNull();
    expect(plain.container.querySelector("[data-forge-highlight]")).toBeNull();
  });
});

describe("jobs of other providers", () => {
  const run = (over: Partial<ProviderRun> = {}): ProviderRun => ({
    id: "r1", provider: "codex", kind: "task", sessionId: "s1", toolUseId: "x", projectId: "p1", prompt: "Baue X", model: null, status: "running",
    steps: [{ kind: "command", detail: "pnpm lint", failed: false }, { kind: "edit", detail: "src/a.ts", failed: false }], stepCount: 2,
    answer: "", error: null, files: [], snapshot: null, denied: [], images: [], threadId: null, startedAt: "", endedAt: null, ...over,
  });
  const answer = (r: ProviderRun | null) => callMock.mockImplementation((m: string) => (m === "providers.run" ? Promise.resolve(r) : m === "images.read" ? Promise.resolve({ mediaType: "image/png", base64: "UE5H" }) : m === "providers.stopRun" ? Promise.resolve(run({ status: "stopped" })) : new Promise(() => {})));
  afterEach(() => callMock.mockReset());

  const card = () => document.querySelector("[data-provider-card]")!;

  it("follows a running task with what the provider says and does, and stops it", async () => {
    answer(run({ steps: [{ kind: "say", detail: "Ich sehe mir die Route an.", failed: false }, { kind: "command", detail: "pnpm lint", failed: false }] }));
    show(tool("mcp__forge__delegate_task", { provider: "codex", task: "Baue X\nmit Y" }, null), true);
    expect(screen.getByRole("region", { name: "Codex arbeitet im Projekt" })).toBeTruthy();
    expect(document.querySelectorAll("img[data-provider=codex]")).toHaveLength(1);
    expect(await screen.findByText("Ich sehe mir die Route an.")).toBeTruthy();
    expect(screen.getByText("pnpm lint")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stoppen" }));
    expect(callMock).toHaveBeenCalledWith("providers.stopRun", { runId: "r1" });
  });

  it("still works when Claude Code moved the call to the background", () => {
    answer(null);
    show(tool("mcp__forge__ask_provider", { provider: "antigravity", task: "Prüfe das" }, { text: 'MCP tool "forge/ask_provider" is still running after 120s. It was moved to the background as task k1 and keeps running' }));
    expect(card().getAttribute("data-provider-card")).toBe("running");
  });

  it("shows the answer, unfolds the changed lines and names what was refused, in either language", async () => {
    answer(run({ status: "done", answer: "Alles **fertig**.", files: [{ path: "src/a.ts", additions: 2, deletions: 1 }, { path: "logo.png", additions: null, deletions: null }], snapshot: { cwd: "x", from: "a", to: "b" }, denied: ["git push"] }));
    show(tool("mcp__forge__delegate_task", { task: "Baue X" }, { text: "Codex is done.\nChanged files: src/a.ts" }));
    expect(screen.getByRole("region", { name: "Codex ist fertig" })).toBeTruthy();
    expect(await screen.findByText("2 Dateien geändert")).toBeTruthy();
    expect(screen.getByText("fertig").tagName).toBe("STRONG");
    expect(screen.getByText("git push")).toBeTruthy();
    expect(screen.getByText("Binärdatei")).toBeTruthy();
    fireEvent.click(screen.getByTitle("src/a.ts"));
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("providers.diff", { runId: "r1", path: "src/a.ts" }));
    fireEvent.click(screen.getByRole("button", { name: "Datei öffnen: src/a.ts" }));
    expect(useUi.getState().selectedFile.p1).toBe("src/a.ts");
  });

  it("folds the way to the answer once the job is over", async () => {
    answer(run({ status: "done", kind: "ask", answer: "Ja.", steps: [{ kind: "read", detail: "a.ts", failed: false }, { kind: "read", detail: "b.ts", failed: false }, { kind: "command", detail: "ls", failed: false }] }));
    show(tool("mcp__forge__ask_provider", { provider: "codex", task: "Prüfe X" }, { text: "Codex hat geantwortet." }));
    fireEvent.click(await screen.findByRole("button", { name: /2 gelesen, 1 Befehl/ }));
    expect(screen.getByText("b.ts")).toBeTruthy();
  });

  it("says why a job failed, also without the stored job", async () => {
    answer(null);
    show(tool("mcp__forge__ask_provider", { provider: "codex", task: "Prüfe X" }, { text: "Fehler: Codex: Limit erreicht", isError: true }));
    expect(await screen.findByText(/Limit erreicht/)).toBeTruthy();
    expect(card().getAttribute("data-provider-card")).toBe("failed");
  });

  it("shows the image and where it is, and falls back to Claude's history", async () => {
    const image = { id: "r1-1", provider: "codex" as const, projectId: "p1", prompt: "Ein Amboss", mediaType: "image/png", width: 16, height: 9, bytes: 3, createdAt: "", savedAs: null };
    answer(run({ kind: "image", status: "done", images: [image] }));
    show(tool("mcp__forge__generate_image", { prompt: "Ein Amboss" }, { text: "Bild erzeugt mit Codex: 16x9 PNG\nNicht im Projekt gespeichert: hero.png gibt es schon. Datei: C:/x\n[Bild]" }));
    expect(((await screen.findByAltText("Ein Amboss")) as HTMLImageElement).src).toMatch(/^blob:/);
    expect(screen.getByText("Nicht im Projekt gespeichert")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__generate_image", { prompt: "Ein Amboss" }, { text: "Image made with Codex: 16x9 PNG\nSaved: public/hero.png\n[Bild]" }));
    expect(await screen.findByRole("button", { name: "public/hero.png" })).toBeTruthy();
    cleanup();
    answer(null);
    show(tool("mcp__forge__generate_image", { prompt: "Ein Amboss" }, { text: "Image made with Codex: 16x9 PNG\nSaved: public/hero.png\n[Bild]" }));
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("sessions.toolImages", expect.anything()));
  });

  it("runs nothing before the approval and says what is allowed", () => {
    const item = tool("mcp__forge__delegate_task", { provider: "codex", task: "Baue X" }, null);
    show({ ...item, approval: { req: { type: "approval.request", requestId: "q", toolUseId: item.use.toolUseId, toolName: item.use.name, input: item.use.input, title: null, description: null, reason: null, allowSessionScope: true, outsideProject: false }, resolved: null } as ToolItem["approval"] }, true);
    expect(callMock).not.toHaveBeenCalledWith("providers.run", expect.anything());
    expect(screen.getByText("Wartet auf dich")).toBeTruthy();
    expect(screen.getByText(/Die KI möchte diese Aufgabe an Codex geben/)).toBeTruthy();
    expect(screen.getAllByText("Baue X").length).toBe(1);
  });
});

describe("FORGE tools in the chat", () => {
  it("shows a saved knowledge entry as a highlighted card that opens the entry", () => {
    show(
      tool("mcp__forge__knowledge_save", { title: "Deploy mit Coolify", summary: "s", content: "c" }, { text: "Gespeichert: deploy-mit-coolify (.forge/knowledge/deploy-mit-coolify.md)." }),
    );
    expect(screen.getByText("Im Projektwissen gespeichert")).toBeTruthy();
    expect(screen.getByText("Deploy mit Coolify")).toBeTruthy();
    expect(screen.getByText("FORGE")).toBeTruthy();
    expect(screen.queryByText(/mcp__forge|forge: knowledge_save/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Eintrag öffnen" }));
    expect(useUi.getState().workspaceTab).toBe("knowledge");
    expect(useUi.getState().knowledgeRequest).toBe("deploy-mit-coolify");
  });

  it("warns about an overlapping entry and opens the result of a merge", () => {
    show(
      tool(
        "mcp__forge__knowledge_save",
        { title: "Deploy mit Docker" },
        { text: "Gespeichert: deploy-mit-docker (.forge/knowledge/deploy-mit-docker.md). Überschneidet sich stark mit: deploy (Deploy). Ist es dasselbe Thema, führe die Einträge mit knowledge_merge zusammen." },
      ),
    );
    expect(screen.getByText("Im Projektwissen gespeichert, überschneidet sich mit anderem Eintrag")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__knowledge_merge", { ids: ["deploy", "deploy-mit-docker"], title: "Deploy" }, { text: "Zusammengeführt: deploy (.forge/knowledge/deploy.md). Gelöscht: deploy-mit-docker." }));
    expect(screen.getByText("Einträge im Projektwissen zusammengeführt")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Eintrag öffnen" }));
    expect(useUi.getState().knowledgeRequest).toBe("deploy");
  });

  it("shows the knowledge check and marking false alarms", () => {
    show(tool("mcp__forge__knowledge_check", {}, { text: "Veraltete Verweise in 2 von 66 Einträgen:\n- a: `x`\n- b: `y`" }));
    expect(screen.getByText("Projektwissen geprüft, veraltete Verweise gefunden")).toBeTruthy();
    expect(screen.getByText("2 Einträge betroffen")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__knowledge_check", {}, { text: "No outdated references (66 entries checked)." }));
    expect(screen.getByText("Projektwissen geprüft, nichts veraltet")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__knowledge_mark_checked", { id: "demo" }, { text: "Als geprüft markiert: demo (`projects/nimbus`)." }));
    expect(screen.getByText("Eintrag im Projektwissen als geprüft markiert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Eintrag öffnen" }));
    expect(useUi.getState().knowledgeRequest).toBe("demo");
    cleanup();
    show(tool("mcp__forge__knowledge_mark_checked", { id: "demo" }, { text: "Nichts zu markieren: demo hat keine fehlenden Verweise." }));
    expect(screen.getByText("Nichts zu markieren, Eintrag ist aktuell")).toBeTruthy();
  });

  it("names refusals and failures instead of reporting success", () => {
    show(tool("mcp__forge__knowledge_save", { title: "Deploy" }, { text: "Nicht gespeichert: Es gibt schon ähnliche Einträge: deploy (Deploy)." }));
    expect(screen.getByText("Nicht gespeichert: ähnlicher Eintrag vorhanden")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Projektwissen öffnen" })).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__start_agent", { task: "Baue den CSV-Export" }, { text: "Fehler: Es laufen schon 5 Agenten dieser Session (höchstens 5)." }));
    expect(screen.getByText("Agent nicht gestartet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agenten ansehen" })).toBeNull();
  });

  it("shows running calls, leaves notifications to their own card and highlights lookups like every FORGE call", () => {
    show(tool("mcp__forge__start_agent", { task: "Baue den CSV-Export", name: "csv-export" }, null), true);
    expect(screen.getByText("Startet parallelen Agenten")).toBeTruthy();
    expect(screen.getByRole("img", { name: "läuft" })).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__notify", { message: "Fertig" }, { text: "Der Nutzer wurde benachrichtigt." }));
    expect(screen.queryByText("Fertig")).toBeNull();
    cleanup();
    show(tool("mcp__forge__knowledge_search", { query: "deploy" }, { text: "Keine Treffer im Projektwissen." }));
    expect(screen.getByText("Projektwissen durchsucht, keine Treffer")).toBeTruthy();
    expect(screen.getByText("FORGE")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__usage_status", {}, { text: "Limit erreicht, wieder frei heute 19:10. Neue Durchläufe scheitern bis dahin.\n5 Stunden: 100 % genutzt, Reset heute 19:10" }));
    expect(screen.getByText("Abo-Nutzung abgefragt, Limit erreicht")).toBeTruthy();
    expect(screen.getByText("100 %")).toBeTruthy();
  });

  it("shows the screenshot of the preview from the transcript, with a placeholder of its size while it loads", async () => {
    let resolve: (v: unknown) => void = () => {};
    callMock.mockImplementation(() => new Promise((r) => (resolve = r)));
    const text = "Titel: Start\nAdresse: http://localhost:5173/\nHTTP-Status: 200\nKonsole: keine Meldungen\nScreenshot: 1280x800 JPEG\n[Bild]";
    const item = tool("mcp__forge__preview_screenshot", {}, { text }, { seqs: [7, 8] });
    show(item);
    expect(screen.getByText("Screenshot der Vorschau")).toBeTruthy();
    expect(screen.getByText("http://localhost:5173/")).toBeTruthy();
    expect(callMock).toHaveBeenCalledWith("sessions.toolImages", { sessionId: "s1", toolUseId: item.use.toolUseId, agentToolUseId: null });
    expect((screen.getByRole("status", { name: "Lädt Bild" }) as HTMLElement).style.aspectRatio).toBe("1280 / 800");
    resolve([{ mediaType: "image/jpeg", base64: "QUJD" }]);
    expect(((await screen.findByAltText("Screenshot der Vorschau")) as HTMLImageElement).src).toMatch(/^blob:/);
    callMock.mockReset();
  });

  it("names console problems and a step that failed", () => {
    show(tool("mcp__forge__preview_console", {}, { text: "Titel: Start\nAdresse: http://localhost:5173/\nZusammenfassung: 2 Fehler; 1 fehlgeschlagene Anfrage" }));
    expect(screen.getByText("Konsole der Vorschau meldet Fehler")).toBeTruthy();
    expect(screen.getByText("2 Fehler; 1 fehlgeschlagene Anfrage")).toBeTruthy();
    cleanup();
    const steps = [{ action: "click", selector: "#a" }, { action: "click", selector: "#b" }];
    show(tool("mcp__forge__preview_interact", { steps }, { text: "Adresse: http://localhost:5173/\nSchritte:\n1. click #a: ok\n2. click #b: Fehler: weg\nAbgebrochen nach Schritt 2 von 2." }));
    expect(screen.getByText("Schritt 2 von 2 in der Vorschau fehlgeschlagen")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__preview_interact", { steps }, null), true);
    expect(screen.getByText("Führt 2 Schritte in der Vorschau aus")).toBeTruthy();
    cleanup();
    show(tool("mcp__forge__preview_screenshot", {}, { text: "Fehler: Für dieses Projekt läuft kein Dev-Server.", isError: true }));
    expect(screen.getByText("Screenshot der Vorschau fehlgeschlagen")).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Lädt Bild" })).toBeNull();
  });
});
