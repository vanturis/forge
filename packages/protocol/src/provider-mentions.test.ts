import { describe, expect, it } from "vitest";
import { findProviderMentions, matchModels, modelQueryAt, providerChoices, providersHinted, type ProviderCatalogEntry } from "./provider-mentions.js";

const CATALOG: ProviderCatalogEntry[] = [
  { id: "codex", models: [{ value: "gpt-6.3-astra", label: "GPT-6.3-Astra" }, { value: "gpt-6.2-astra", label: "GPT-6.2-Astra" }, { value: "gpt-6-luna", label: "GPT-6-Luna" }] },
  { id: "antigravity", models: [{ value: "gemini-helium-high", label: "Gemini Helium (High)" }, { value: "gemini-helium-low", label: "Gemini Helium (Low)" }, { value: "gemini-4-hydrogen-high", label: "Gemini Hydrogen (High)" }] },
];
const find = (text: string) => findProviderMentions(text, CATALOG).map((m) => [text.slice(m.start, m.end), m.provider, m.model]);
const choice = (text: string) => providerChoices(findProviderMentions(text, CATALOG));

describe("providers named in a message", () => {
  it("knows the words people use for them", () => {
    expect(find("Mache die Grafik oben mit Codex schöner")).toEqual([["Codex", "codex", null]]);
    expect(find("@codex bau das, und Gemini prüft.")).toEqual([["@codex", "codex", null], ["Gemini", "antigravity", null]]);
    expect(find("frag ChatGPT")).toEqual([["ChatGPT", "codex", null]]);
    expect(providersHinted("Bau das Menü um")).toEqual([]);
  });

  it("knows a model by its full name, however it is written", () => {
    for (const t of ["mit GPT-6.3-Astra", "mit gpt 6.3 astra", "mit gpt-6.3-astra."]) expect(choice(t), t).toEqual([{ provider: "codex", model: "gpt-6.3-astra" }]);
    expect(find("nimm Gemini Helium (Low), bitte")).toEqual([["Gemini Helium (Low)", "antigravity", "gemini-helium-low"]]);
    expect(choice("nimm Gemini Helium")).toEqual([{ provider: "antigravity", model: "gemini-helium-high" }]);
  });

  it("knows the short name of a model only next to its provider", () => {
    expect(find("Codex mit dem Modell Luna soll das bauen")).toEqual([["Codex", "codex", null], ["Luna", "codex", "gpt-6-luna"]]);
    expect(choice("Codex Astra")).toEqual([{ provider: "codex", model: "gpt-6.3-astra" }]);
    expect(choice("Codex 6.2 Astra")).toEqual([{ provider: "codex", model: "gpt-6.2-astra" }]);
    expect(find("Die Katze Luna schläft")).toEqual([]);
  });

  it("leaves files, packages and vendors alone", () => {
    for (const t of ["öffne codex.ts", "src/codex/run", "gpt-client bauen", "Google Analytics einbauen", "OpenAI-Key", "x@codex.de"]) expect(find(t), t).toEqual([]);
  });

  it("offers models right behind the provider until one is chosen", () => {
    const at = (text: string) => modelQueryAt(text, text.length, findProviderMentions(text, CATALOG));
    expect(at("mach das mit Codex")).toMatchObject({ provider: "codex", query: "" });
    expect(at("mach das mit Codex ast")).toMatchObject({ query: "ast" });
    expect(at("mach das mit Codex GPT-6-Luna")).toBeNull();
    expect(at("Codex soll das bauen")).toBeNull();
    expect(matchModels("ast", CATALOG[0]!.models).map((m) => m.value)).toEqual(["gpt-6.3-astra", "gpt-6.2-astra"]);
  });
});
