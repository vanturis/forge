import { describe, expect, it } from "vitest";
import { findProviderMentions, matchModels, modelQueryAt, providerChoices, providersHinted, shiftSpans, type ProviderCatalogEntry } from "./provider-mentions.js";

const CATALOG: ProviderCatalogEntry[] = [
  { id: "codex", models: [{ value: "gpt-6.3-astra", label: "GPT-6.3-Astra" }, { value: "gpt-6.2-astra", label: "GPT-6.2-Astra" }, { value: "gpt-6-luna", label: "GPT-6-Luna" }] },
  { id: "antigravity", models: [{ value: "gemini-helium-high", label: "Gemini Helium (High)" }, { value: "gemini-helium-low", label: "Gemini Helium (Low)" }, { value: "gemini-4-hydrogen-high", label: "Gemini Hydrogen (High)" }] },
];
const find = (text: string) => findProviderMentions(text, CATALOG).map((m) => [text.slice(m.start, m.end), m.provider, m.model]);
const ALL: ProviderCatalogEntry[] = [...CATALOG, { id: "claude", models: [{ value: "opus", label: "Opus 5.6" }] }];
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

  it("knows a name however it is written or mistyped", () => {
    const who = (text: string) => findProviderMentions(text, ALL).map((m) => [text.slice(m.start, m.end), m.provider]);
    for (const n of ["Anti-Gravity", "anti gravity", "Anti_Gravity", "ANTIGRAVITY", "Antigravty", "Antigravitiy", "antigravtiy", "Anitgravity", "Anti-Gravty", "Anty Gravity", "Gemni", "Geminni", "Jemini", "agy"]) {
      expect(who(`mach das mit ${n}, bitte`), n).toEqual([[n, "antigravity"]]);
      expect(providersHinted(n), n).toContain("antigravity");
    }
    for (const n of ["Kodex", "Codx", "Coddex", "cdoex", "Chat GPT", "chat-gpt", "ChatGTP", "Chat GBT", "chatgp"]) {
      expect(who(`mach das mit ${n}.`), n).toEqual([[n, "codex"]]);
      expect(providersHinted(n), n).toContain("codex");
    }
    for (const n of ["Claud", "Cloude", "Cluade", "Klaude", "claude-code", "Cloud Code"]) {
      expect(who(`frag ${n} dazu`), n).toEqual([[n, "claude"]]);
      expect(providersHinted(n), n).toContain("claude");
    }
    expect(who("frag @Anti-Gravity")).toEqual([["@Anti-Gravity", "antigravity"]]);
    expect(find("nimm Gemni Helim")).toEqual([["Gemni", "antigravity", null], ["Helim", "antigravity", "gemini-helium-high"]]);
  });

  it("does not take other words for a slip", () => {
    const text = "Der Code, codes, Coder und Codec im Kontext der Cloud: a clause, Claudia, Claus, clouds, gemein, gemeine, Gemeinde, Antigravitation, Antigravität, anti gravitation, Gravity, Chat, chatten, agent, complex, Cortex, codx.ts, anti-gravity-tool";
    expect(findProviderMentions(text, ALL)).toEqual([]);
  });

  it("leaves out what the user took out, with the model named behind it", () => {
    const text = "Codex Luna baut, Codex prüft";
    const at = (plain: Array<{ start: number; end: number }>) => findProviderMentions(text, CATALOG, plain).map((m) => [m.start, m.model]);
    expect(at([])).toEqual([[0, null], [6, "gpt-6-luna"], [17, null]]);
    expect(at([{ start: 0, end: 5 }])).toEqual([[17, null]]);
    expect(at([{ start: 6, end: 10 }])).toEqual([[0, null], [17, null]]);
    expect(at([{ start: 0, end: text.length }])).toEqual([]);
  });

  it("keeps the taken out words marked while the text around them changes", () => {
    const marked = (before: string, after: string, word: string) => {
      const start = before.indexOf(word);
      return shiftSpans(before, after, [{ start, end: start + word.length }]).map((s) => after.slice(s.start, s.end));
    };
    expect(marked("Der Codex", "Der Codex ist", "Codex")).toEqual(["Codex"]);
    expect(marked("Der Codex ist", "Der alte Codex ist", "Codex")).toEqual(["Codex"]);
    expect(marked("Der Codex ist", "Der Code ist", "Codex")).toEqual([]);
    expect(marked("Der Codex ist", "", "Codex")).toEqual([]);
    // Another text altogether, not this one edited.
    expect(marked("Der Codex ist", "Bau das mit Codex um", "Codex")).toEqual([]);
    const text = "  Der Codex und Codex ";
    expect(shiftSpans(text, "Ein Codex und Codex", [{ start: 16, end: 21 }], true)).toEqual([{ start: 14, end: 19 }]);
    expect(shiftSpans(text, "Der Codex", [{ start: 16, end: 21 }], true)).toEqual([]);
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
