import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { GeneratedImage, ProviderRun, ProviderState } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";
import { RpcCallError } from "@/lib/rpc";
import { keys } from "@/lib/queries";

type RpcModule = typeof RpcModuleNs;
const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<RpcModule>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { ImageDialogHost } = await import("./ImageDialog");
const { ProviderSettings } = await import("../settings/ProviderSettings");
const { imageName, ProviderImage } = await import("./provider-image");
const { useImageDialog } = await import("@/stores/image-dialog");
const { useUi } = await import("@/stores/ui");

const state = (over: Partial<ProviderState> = {}): ProviderState => ({ id: "codex", enabled: true, path: "/bin/codex", version: "1.0.0", loggedIn: true, model: null, effort: null, subagentEffort: null, models: [], setup: { task: null, phase: "idle", url: null, log: [], message: null }, ...over });
const image: GeneratedImage = { id: "r1-1", provider: "codex", projectId: "p1", prompt: "Ein Amboss", mediaType: "image/png", width: 16, height: 9, bytes: 3, createdAt: "", savedAs: null };
const run = (over: Partial<ProviderRun> = {}): ProviderRun => ({ id: "r1", provider: "codex", kind: "image", sessionId: null, toolUseId: null, projectId: "p1", prompt: "Ein Amboss", model: null, status: "running", steps: [], stepCount: 0, answer: "", error: null, files: [], snapshot: null, denied: [], images: [], threadId: null, startedAt: "", endedAt: null, ...over });
const settings = { providers: { antigravity: { enabled: false, path: null, model: null }, codex: { enabled: true, path: null, model: null } } };

let providers: ProviderState[];
let qc: QueryClient;
let replies: Record<string, (p: never) => unknown>;

function show(node = <ImageDialogHost />) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>{node}</TooltipProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  providers = [state({ id: "antigravity", enabled: false, path: null, loggedIn: null }), state()];
  replies = {
    "settings.get": () => settings,
    "providers.list": () => providers,
    "projects.get": () => ({ id: "p1", name: "shop" }),
    "images.list": () => [],
    "images.read": () => ({ mediaType: "image/png", base64: "UE5H" }),
    "images.generate": () => run(),
    "providers.runs": () => [run()],
    "images.save": () => ({ path: "public/images/ein-amboss.png" }),
  };
  callMock.mockImplementation(async (m: string, p: never) => {
    const fn = replies[m];
    if (!fn) throw new Error(`unexpected ${m}`);
    return fn(p);
  });
  useImageDialog.setState({ open: true, projectId: "p1", draftKey: "s1", prompt: "", aspect: "1:1", references: [], runId: null });
});
afterEach(() => {
  cleanup();
  callMock.mockReset();
});

describe("image dialog", () => {
  const generate = async () => {
    const button = await screen.findByRole("button", { name: "Generieren" });
    fireEvent.change(screen.getByPlaceholderText(/Motiv/), { target: { value: "Ein Amboss" } });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    await screen.findByText("Codex erzeugt das Bild");
  };

  it("makes an image, shows it and saves it into the project, replacing only when asked", async () => {
    show();
    await generate();
    expect(callMock).toHaveBeenCalledWith("images.generate", { prompt: "Ein Amboss", provider: "codex", aspect: "1:1", references: [], projectId: "p1" });
    act(() => void qc.setQueryData(keys.providerRun("r1"), run({ status: "done", images: [image] })));
    expect(await screen.findByAltText("Ein Amboss")).toBeTruthy();
    const target = (await screen.findByLabelText("Pfad in shop")) as HTMLInputElement;
    expect(target.value).toBe("public/images/ein-amboss");
    replies["images.save"] = (p: { overwrite: boolean }) => {
      if (!p.overwrite) throw new RpcCallError("CONFLICT", "gibt es schon");
      return { path: "public/images/ein-amboss.png" };
    };
    fireEvent.click(screen.getByRole("button", { name: "Im Projekt speichern" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ersetzen" }));
    await waitFor(() => expect(callMock).toHaveBeenLastCalledWith("images.save", { imageId: "r1-1", projectId: "p1", path: "public/images/ein-amboss", overwrite: true }));
  });

  it("shows only the field while the image is made, and the description again for the next one", async () => {
    show();
    await generate();
    expect(screen.queryByPlaceholderText(/Motiv/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Generieren" })).toBeNull();
    expect(screen.getByText("Ein Amboss")).toBeTruthy();
    act(() => void qc.setQueryData(keys.providerRun("r1"), run({ status: "done", images: [image] })));
    fireEvent.click(await screen.findByRole("button", { name: "Neues Bild" }));
    expect(((await screen.findByPlaceholderText(/Motiv/)) as HTMLTextAreaElement).value).toBe("Ein Amboss");
  });

  it("takes the result as reference for the next one", async () => {
    show();
    await generate();
    act(() => void qc.setQueryData(keys.providerRun("r1"), run({ status: "done", images: [image] })));
    fireEvent.click(await screen.findByRole("button", { name: "Weiter bearbeiten" }));
    expect(useImageDialog.getState().references).toEqual([{ ref: { kind: "image", imageId: "r1-1" }, name: "ein-amboss" }]);
  });

  it("says why no image was made", async () => {
    show();
    await generate();
    act(() => void qc.setQueryData(keys.providerRun("r1"), run({ status: "failed", error: "Limit erreicht" })));
    expect(await screen.findByText("Limit erreicht")).toBeTruthy();
    expect((screen.getByPlaceholderText(/Motiv/) as HTMLTextAreaElement).value).toBe("Ein Amboss");
  });

  it("leads to the settings without a provider", async () => {
    providers = [state({ enabled: false })];
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Anbieter einrichten" }));
    expect(useUi.getState().settingsSection).toBe("providers");
    expect(useImageDialog.getState().open).toBe(false);
  });

  it("opens an image large on a click", async () => {
    show(<ProviderImage image={image} draftKey="s1" projectId="p1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Groß anzeigen/ }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("button", { name: "In den Chat" })).toBeTruthy();
  });

  it("makes a short file name from the description", () => {
    expect(imageName("Größeres Hero-Bild, blau!")).toBe("groesseres-hero-bild-blau");
    expect(imageName("eins zwei drei vier fünf sechs sieben acht neun zehn").length).toBeLessThanOrEqual(40);
    expect(imageName("!!!")).toBe("image");
  });
});

describe("provider settings", () => {
  const view = () => show(<ProviderSettings s={settings as never} save={async () => true} />);
  beforeEach(() => {
    replies["system.diagnostics"] = () => ({ claude: { found: true, version: "2.1.355 (Claude Code)" }, auth: { loggedIn: true, subscriptionType: "max", rateLimitTier: null } });
  });

  it("lists Claude Code first, with its account", async () => {
    view();
    await screen.findByRole("region", { name: "Codex" });
    await screen.findByRole("region", { name: "Claude Code" });
    expect(screen.getAllByRole("region").map((c) => c.getAttribute("aria-label"))).toEqual(["Claude Code", "Antigravity", "Codex"]);
    expect(screen.getByText(/Version 2\.1\.355/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Claude Code" })).getByText("Führt neue Sessions")).toBeTruthy();
  });

  it("installs, signs in and switches on step by step", async () => {
    providers = [state({ id: "antigravity", enabled: false, path: null, loggedIn: null }), state({ enabled: false, loggedIn: false })];
    replies["providers.install"] = () => ({ ...providers[0], setup: { task: "install", phase: "running", url: null, log: ["Downloading"], message: null } });
    replies["providers.login"] = () => state({ enabled: false, loggedIn: false, setup: { task: "login", phase: "running", url: "https://example.com/x", log: [], message: null } });
    view();
    fireEvent.click(await screen.findByRole("button", { name: "Installieren" }));
    expect(await screen.findByText("Downloading")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Codex einschalten" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));
    expect(await screen.findByRole("button", { name: "Seite öffnen" })).toBeTruthy();
  });

  it("says before the switch where project content goes, and saves it", async () => {
    providers = [state({ id: "antigravity", enabled: false }), state({ enabled: false })];
    replies["providers.configure"] = () => state({ enabled: true });
    view();
    expect(await screen.findByText(/Inhalte deiner Projekte an OpenAI/)).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Codex einschalten" }));
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("providers.configure", { provider: "codex", enabled: true }));
  });
});
