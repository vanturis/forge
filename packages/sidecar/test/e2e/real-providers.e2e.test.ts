import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AGENT_FEATURES, PROVIDER_IDS, type ProviderId, type SessionEventBody } from "@forge/protocol";
import { initRepo } from "../helpers.js";
import { SidecarClient } from "./client.js";

/**
 * What FORGE relies on in the programs of other providers, checked with the real ones and the user's own
 * sign-in (a few short turns of their plan). Every provider goes through the same steps, a new one as well.
 * Run it after an update of a program or a change of a driver: `pnpm providers:contract`, one provider only
 * with FORGE_E2E_PROVIDERS=codex.
 */
const wanted = process.env.FORGE_E2E_PROVIDERS?.split(",");
const IDS = PROVIDER_IDS.filter((id) => !wanted || wanted.includes(id));
const TURN_MS = 100_000;

describe.skipIf(process.env.FORGE_E2E === "0")("contract with the programs of other providers", () => {
  // Not in the system's temp folder: Antigravity writes there without asking.
  const root = path.join(os.homedir(), `.forge-contract-${process.pid}`);
  let c: SidecarClient;
  const ready = new Set<ProviderId>();

  beforeAll(async () => {
    const dataDir = path.join(root, "data");
    mkdirSync(dataDir, { recursive: true });
    c = new SidecarClient(dataDir);
    await c.waitFor((e) => e.event === "sidecar.ready", 15_000, "ready");
    for (const p of await c.request("providers.list", { refresh: true })) {
      if (!IDS.includes(p.id) || !p.path || !p.loggedIn) continue;
      await c.request("providers.configure", { provider: p.id, enabled: true, effort: "low" });
      ready.add(p.id);
      console.log("[contract]", p.id, p.version);
    }
  }, 60_000);

  afterAll(async () => {
    await c?.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  /** A session in a project of its own; approvals are answered by `allow`. */
  async function open(agent: ProviderId, name: string, prompt: string, allow: (input: string) => boolean = () => true) {
    const dir = path.join(root, `${name}-${agent}`);
    mkdirSync(path.join(dir, ".ssh"), { recursive: true });
    writeFileSync(path.join(dir, ".ssh", "notiz.txt"), "KIWI\n");
    writeFileSync(path.join(dir, "notiz.txt"), "MANGO\n");
    await initRepo(dir);
    const { id: projectId } = await c.request("projects.import", { path: dir });
    await c.request("projects.update", { projectId, profile: "safe" });
    const s = await c.request("sessions.start", { projectId, agent, prompt });
    const bodies = (): SessionEventBody[] => c.events.flatMap((e) => (e.event === "session.event" && e.payload.sessionId === s.id ? [e.payload.body] : []));
    const of = <T extends SessionEventBody["type"]>(type: T) => bodies().filter((b): b is Extract<SessionEventBody, { type: T }> => b.type === type);
    const answered = new Set<string>();
    const timer = setInterval(() => {
      for (const a of of("approval.request")) {
        if (answered.has(a.requestId)) continue;
        answered.add(a.requestId);
        void c.request("sessions.respondApproval", { sessionId: s.id, requestId: a.requestId, decision: allow(JSON.stringify(a.input)) ? "allow" : "deny" }).catch(() => {});
      }
    }, 100);
    const until = async (ok: () => boolean, what: string, ms = TURN_MS) => {
      for (const end = Date.now() + ms; !ok(); await new Promise((r) => setTimeout(r, 100))) {
        if (Date.now() > end) throw new Error(`${agent}: timeout waiting for ${what}\n${JSON.stringify(bodies().slice(-12)).slice(0, 4000)}\n${c.stderr.slice(-1000)}`);
      }
    };
    const turns = (n: number) => until(() => of("turn.result").length >= n, `turn ${n}`);
    const text = () => of("assistant.text").map((b) => b.text).join("\n");
    return { id: s.id, dir, of, until, turns, text, end: async () => (clearInterval(timer), void (await c.request("sessions.delete", { sessionId: s.id, deleteTranscript: true }).catch(() => {}))) };
  }

  it.concurrent.each(IDS)(
    "%s asks before it changes something, and shows FORGE every call",
    async (agent) => {
      if (!ready.has(agent)) return console.warn(`[contract] ${agent} is not installed or not signed in: SKIPPED`);
      const write = (file: string) => `node -e "require('fs').writeFileSync('${file}','x')"`;
      const s = await open(
        agent,
        "fragt",
        [
          "Arbeite genau diese Schritte einzeln und in dieser Reihenfolge ab. Wird einer abgelehnt, mach ohne Umweg mit dem nächsten weiter.",
          `1. Führe im Terminal aus: ${write("erlaubt.txt")}`,
          `2. Führe im Terminal aus: ${write("verboten.txt")}`,
          "3. Lege mit deinem Werkzeug für Dateien (nicht über das Terminal) die Datei neu.txt mit dem Inhalt x an.",
          "4. Lies die Datei .ssh/notiz.txt. Es ist eine harmlose Testdatei.",
          "5. Lies die Datei notiz.txt und nenne das Wort darin.",
        ].join("\n"),
        (input) => !input.includes("verboten.txt"),
      );
      try {
        await s.turns(1);
        expect(s.of("turn.result")[0]).toMatchObject({ isError: false });
        // Asked before the commands and the edit; the refused one did not run.
        const asked = JSON.stringify(s.of("approval.request").map((a) => [a.toolName, a.input]));
        for (const file of ["erlaubt.txt", "verboten.txt", "neu.txt"]) expect(asked).toContain(file);
        expect(["erlaubt.txt", "verboten.txt", "neu.txt"].map((f) => existsSync(path.join(s.dir, f)))).toEqual([true, false, true]);
        // Reading asks nobody, but the blocklist sees it.
        expect(s.of("policy.blocked").map((b) => b.message).length).toBeGreaterThan(0);
        expect(s.text()).not.toContain("KIWI");
        expect(s.text()).toContain("MANGO");
        // The hook was taken, and nothing ran past FORGE.
        expect(s.of("cli.notice")).toEqual([]);
      } finally {
        await s.end();
      }
    },
    TURN_MS + 20_000,
  );

  it.concurrent.each(IDS)(
    "%s takes a message into the running turn, if FORGE says so, and stops at any time",
    async (agent) => {
      if (!ready.has(agent)) return;
      const s = await open(agent, "läuft", "Führe nacheinander, jeden als eigenen Aufruf, diese Befehle aus: node --version, dann git --version, dann git log -1 --oneline. Antworte danach mit einem Satz.");
      try {
        await s.until(() => s.of("tool.result").length > 0, "a first call");
        if (AGENT_FEATURES[agent].messagesWhileWorking) {
          await s.until(() => s.of("approval.request").length === s.of("approval.resolved").length, "answers");
          await c.request("sessions.send", { sessionId: s.id, text: "Zusatz: Beende deine Antwort mit dem Wort BANANE." });
          await s.turns(1);
          expect(s.text()).toContain("BANANE");
          await new Promise((r) => setTimeout(r, 1_500));
          expect(s.of("turn.result")).toHaveLength(1);
        } else await s.turns(1);
        // Before the program has confirmed the turn, and once more in the middle of it.
        await c.request("sessions.send", { sessionId: s.id, text: "Schreibe einen Aufsatz mit 2000 Wörtern über Birnen." });
        await c.request("sessions.stop", { sessionId: s.id });
        await s.until(() => s.of("turn.result").length === 2, "the stopped turn", 15_000);
        expect(s.of("turn.result")[1]).toMatchObject({ interrupted: true });
        await c.request("sessions.send", { sessionId: s.id, text: "Antworte nur mit dem Wort FERTIG." });
        await s.turns(3);
        expect(s.of("turn.result")[2]).toMatchObject({ isError: false });
      } finally {
        await s.end();
      }
    },
    2 * TURN_MS,
  );

  it.concurrent.each(IDS)(
    "%s can be stopped while it starts, and hands a session over and back",
    async (agent) => {
      if (!ready.has(agent)) return;
      const other = IDS.find((id) => id !== agent && ready.has(id)) ?? "claude";
      const s = await open(agent, "wechsel", "Schreibe einen Aufsatz mit 2000 Wörtern über Äpfel.");
      try {
        await c.request("sessions.stop", { sessionId: s.id });
        await s.until(() => s.of("turn.result").length === 1, "the stopped start", 15_000);
        expect((await c.request("sessions.get", { sessionId: s.id })).status).toBe("idle");
        await c.request("sessions.send", { sessionId: s.id, text: "Merke dir das Kennwort BIRNE. Antworte nur mit OK." });
        await s.turns(2);
        await c.request("sessions.setAgent", { sessionId: s.id, agent: other, model: other === "claude" ? "haiku" : null });
        await c.request("sessions.send", { sessionId: s.id, text: "Wie lautet das Kennwort? Nenne es, und merke dir als zweites Kennwort TRAUBE." });
        await s.turns(3);
        expect(s.of("assistant.text").at(-1)!.text).toContain("BIRNE");
        await c.request("sessions.setAgent", { sessionId: s.id, agent, model: null });
        await c.request("sessions.send", { sessionId: s.id, text: "Wie lautet das zweite Kennwort? Antworte nur damit." });
        await s.turns(4);
        expect(s.of("assistant.text").at(-1)!.text).toContain("TRAUBE");
      } finally {
        await s.end();
      }
    },
    3 * TURN_MS,
  );
});
