import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { findProviderMentions, type ProviderCatalogEntry } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

type RpcModule = typeof RpcModuleNs;
const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<RpcModule>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { ProviderChoiceBar, ProviderRefs, useNamedProviders, withModel } = await import("./provider-mentions");
const { useUi } = await import("@/stores/ui");

const MODELS = [{ value: "gpt-6.3-astra", label: "GPT-6.3-Astra" }, { value: "gpt-6-luna", label: "GPT-6-Luna" }];
const CATALOG: ProviderCatalogEntry[] = [{ id: "codex", models: MODELS }];

afterEach(() => {
  cleanup();
  callMock.mockReset();
});

const onOnlyWord = vi.fn();
function Bar({ text }: { text: string }) {
  return <ProviderChoiceBar named={useNamedProviders(text, "claude")} onModel={() => {}} onOnlyWord={onOnlyWord} />;
}

function show(text: string) {
  callMock.mockImplementation(async (m: string) => {
    if (m === "settings.get") return { providers: { codex: { enabled: true, path: null, model: null }, antigravity: { enabled: false, path: null, model: null } } };
    if (m === "providers.models") return MODELS;
    throw new Error(m);
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (t: string) => (
    <QueryClientProvider client={qc}>
      <Bar text={t} />
    </QueryClientProvider>
  );
  const r = render(ui(text));
  return (t: string) => r.rerender(ui(t));
}

describe("providers named while typing", () => {
  it("asks for nothing until a provider is named, then says who takes over with which model", async () => {
    const type = show("Bau das Menü um");
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("settings.get", {}));
    expect(callMock).not.toHaveBeenCalledWith("providers.models", expect.anything());
    type("Bau das Menü mit Codex Luna um");
    expect(await screen.findByText("Codex")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Modell für Codex wählen" })).toHaveProperty("textContent", "GPT-6-Luna");
    expect(callMock).toHaveBeenCalledWith("providers.models", { provider: "codex" });
  });

  it("takes a name out from its chip, also a mistyped one", async () => {
    show("Bau das mit Kodex");
    fireEvent.click(await screen.findByRole("button", { name: "Codex hier nicht verwenden" }));
    expect(onOnlyWord).toHaveBeenCalledWith([expect.objectContaining({ start: 12, end: 17, provider: "codex" })]);
  });

  it("leads to the settings for a provider that is off", async () => {
    show("Frag Gemini");
    fireEvent.click(await screen.findByRole("button", { name: "Einrichten" }));
    expect(useUi.getState()).toMatchObject({ settingsOpen: true, settingsSection: "providers" });
    expect(callMock).not.toHaveBeenCalledWith("providers.models", expect.anything());
  });

  it("writes the chosen model into the text", () => {
    const set = (text: string, label: string | null) => withModel(text, findProviderMentions(text, CATALOG), "codex", label).text;
    expect(set("Bau das mit Codex um", "GPT-6-Luna")).toBe("Bau das mit Codex GPT-6-Luna um");
    expect(set("Bau das mit Codex GPT-6-Luna um", "GPT-6.3-Astra")).toBe("Bau das mit Codex GPT-6.3-Astra um");
    expect(set("Bau das mit Codex GPT-6-Luna um", null)).toBe("Bau das mit Codex um");
    expect(set("Bau das mit GPT-6-Luna um", null)).toBe("Bau das mit Codex um");
  });

  it("shows under a sent message who got the work", () => {
    render(<ProviderRefs refs={[{ provider: "codex", model: "gpt-6-luna", label: "GPT-6-Luna" }]} />);
    expect(screen.getByText("GPT-6-Luna")).toBeTruthy();
  });
});
