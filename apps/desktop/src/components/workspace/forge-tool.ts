/** What a call of a FORGE tool (mcp__forge__…) means, for its own card in the chat. */
import type { DevToolsSection } from "@/stores/ui";
import { AGENT_IDS, AGENT_NAMES, type AgentId } from "@forge/protocol";
import { t } from "@/i18n";

export type ForgeToolIcon =
  | "knowledge"
  | "dev"
  | "notify"
  | "agentStart"
  | "agentStatus"
  | "agentMessage"
  | "agentMerge"
  | "agentDiscard"
  | "usage"
  | "screenshot"
  | "console"
  | "interact"
  | "projects"
  | "projectAdd"
  | "projectEdit"
  | "projectRemove"
  | "provider"
  | "image"
  | "forge";

/** Where the card's button leads: an entry of the knowledge (or the list), the agents, the dev tools. */
export type ForgeTarget =
  | { kind: "knowledge"; id: string | null }
  | { kind: "agents" }
  | { kind: "devtools"; section: DevToolsSection }
  /** a project by its id, or the project list (id null) */
  | { kind: "project"; id: string | null };

export interface ForgeToolView {
  title: string;
  /** what the call was about: title of the entry, branch of the agent, search words */
  ref: string | null;
  icon: ForgeToolIcon;
  tone: "accent" | "warning" | "danger";
  target: ForgeTarget | null;
  /** the other AI provider that works, shown with its mark */
  provider?: AgentId | null;
  /** shown elsewhere already: a notification has its own card */
  hidden: boolean;
}

const FORGE_PREFIX = /^mcp__forge__(.+)$/;

export function forgeToolName(name: string): string | null {
  return FORGE_PREFIX.exec(name)?.[1] ?? null;
}

const DEV_TARGET: Record<string, string> = t.chat.forgeTools.devTargets;
const DEV_ACTION: Record<string, { done: string; running: string; failed: string }> = t.chat.forgeTools.devActions;

function str(input: Record<string, unknown>, key: string): string | null {
  const v = input[key];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

const line = (text: string, label: string) => new RegExp(`^${label}: (.+)$`, "m").exec(text)?.[1]?.trim() ?? null;
/** what the preview reported as problems: console errors, exceptions, failed requests */
const PROBLEMS = /Fehler|Ausnahme|fehlgeschlagene Anfrage|\berrors?\b|exception|failed request/;

/** Size of the screenshot a preview tool returned ("Screenshot: 1280x800 JPEG"), null without one. */
export function previewShot(tool: string, text: string): { width: number; height: number } | null {
  if (tool !== "preview_screenshot" && tool !== "preview_interact") return null;
  const m = /^Screenshot: (\d+)x(\d+)/m.exec(text);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : null;
}

/** The tools of other AI providers; their card follows the job (ProviderRunCard). */
export const PROVIDER_TOOLS: ReadonlySet<string> = new Set(["ask_provider", "delegate_task", "generate_image"]);

/** Claude Code's own words for a call that goes on in the background: the job is not done yet. */
export const IN_BACKGROUND = /is still running after \d+s\. It was moved to the background/;

/** The provider: from the call, else from the answer ("Codex ist fertig.", "Image made with Codex: …"). */
export function providerOf(input: Record<string, unknown>, text = ""): AgentId | null {
  const first = text.split("\n", 1)[0]!;
  return AGENT_IDS.find((p) => p === input.provider) ?? AGENT_IDS.find((p) => first.includes(AGENT_NAMES[p])) ?? null;
}

function providerName(input: Record<string, unknown>, text: string): string | null {
  const id = providerOf(input, text);
  return id && AGENT_NAMES[id];
}

/** What the user allows with a provider's tool, in place of its raw name; null for other tools. */
export function providerApproval(toolName: string, input: Record<string, unknown>): string | null {
  const tool = forgeToolName(toolName);
  const name = providerName(input, "") ?? t.chat.forgeTools.otherProvider;
  return tool === "delegate_task" ? t.chat.forgeTools.approveTask(name) : tool === "generate_image" ? t.chat.forgeTools.approveImage(providerName(input, "")) : null;
}

/**
 * `result` is null while the call runs. Some tools answer a refusal as normal text ("Fehler: …",
 * "Nicht gespeichert: …"); those count as failed or as a warning, not as done.
 */
export function forgeToolView(tool: string, input: Record<string, unknown>, result: { text: string; isError: boolean } | null): ForgeToolView {
  const text = result?.text.trim() ?? "";
  // The texts come from the sidecar in the language set when the tool ran: both are recognized.
  const failed = !!result && (result.isError || /^(?:Fehler|Error):/.test(text));
  const done = !!result && !failed;
  const view = (v: Omit<ForgeToolView, "tone" | "hidden"> & { failedTitle: string; tone?: ForgeToolView["tone"]; hidden?: boolean }): ForgeToolView => ({
    title: failed ? v.failedTitle : v.title,
    ref: v.ref,
    icon: v.icon,
    tone: failed ? "danger" : (v.tone ?? "accent"),
    target: failed ? null : v.target,
    provider: v.provider ?? null,
    hidden: v.hidden ?? false,
  });

  switch (tool) {
    case "knowledge_save": {
      // The sidecar answers in the language set when the tool ran; a card from before a switch has the other one.
      const refused = done && /^(?:Nicht gespeichert|Not saved)/.test(text);
      const overlapping = done && /Überschneidet sich stark mit|Overlaps heavily with/.test(text);
      const savedId = /^(?:Gespeichert|Aktualisiert|Saved|Updated): (\S+)/.exec(text)?.[1] ?? null;
      const saved = /^(?:Aktualisiert|Updated)/.test(text) ? t.chat.forgeTools.knowledgeUpdated : t.chat.forgeTools.knowledgeSaved;
      return view({
        title: !result ? t.chat.forgeTools.knowledgeSaving : refused ? t.chat.forgeTools.knowledgeRefused : overlapping ? t.chat.forgeTools.knowledgeOverlapping(saved) : saved,
        failedTitle: t.chat.forgeTools.knowledgeSaveFailed,
        ref: str(input, "title"),
        icon: "knowledge",
        tone: refused || overlapping ? "warning" : "accent",
        target: refused ? { kind: "knowledge", id: null } : { kind: "knowledge", id: savedId ?? str(input, "id") },
      });
    }
    case "knowledge_merge":
      return view({
        title: result ? t.chat.forgeTools.knowledgeMerged : t.chat.forgeTools.knowledgeMerging,
        failedTitle: t.chat.forgeTools.knowledgeMergeFailed,
        ref: str(input, "title"),
        icon: "knowledge",
        target: { kind: "knowledge", id: /^(?:Zusammengeführt|Merged): (\S+)/.exec(text)?.[1] ?? null },
      });
    case "knowledge_read":
      return view({
        title: result ? t.chat.forgeTools.knowledgeRead : t.chat.forgeTools.knowledgeReading,
        failedTitle: t.chat.forgeTools.knowledgeReadFailed,
        ref: str(input, "id"),
        icon: "knowledge",
        target: { kind: "knowledge", id: str(input, "id") },
      });
    case "knowledge_search":
      return view({
        title: !result ? t.chat.forgeTools.knowledgeSearching : /^(?:Keine Treffer|No hits)/.test(text) ? t.chat.forgeTools.knowledgeSearchedNone : t.chat.forgeTools.knowledgeSearched,
        failedTitle: t.chat.forgeTools.knowledgeSearchFailed,
        ref: str(input, "query"),
        icon: "knowledge",
        target: { kind: "knowledge", id: null },
      });
    case "knowledge_delete": {
      const missing = done && /^(?:Kein Eintrag|No entry)/.test(text);
      return view({
        title: !result ? t.chat.forgeTools.knowledgeDeleting : missing ? t.chat.forgeTools.knowledgeNotFound : t.chat.forgeTools.knowledgeDeleted,
        failedTitle: t.chat.forgeTools.knowledgeDeleteFailed,
        ref: str(input, "id"),
        icon: "knowledge",
        tone: missing ? "warning" : "accent",
        target: { kind: "knowledge", id: null },
      });
    }
    case "knowledge_check": {
      const clean = done && /^(?:Keine veralteten|No outdated)/.test(text);
      const stale = /^(?:Veraltete Verweise in|Outdated references in) (\d+)/.exec(text)?.[1];
      return view({
        title: !result ? t.chat.forgeTools.knowledgeChecking : clean ? t.chat.forgeTools.knowledgeCheckedClean : t.chat.forgeTools.knowledgeCheckedStale,
        failedTitle: t.chat.forgeTools.knowledgeCheckFailed,
        ref: stale ? t.chat.forgeTools.knowledgeStaleCount(Number(stale)) : null,
        icon: "knowledge",
        tone: done && !clean ? "warning" : "accent",
        target: { kind: "knowledge", id: null },
      });
    }
    case "knowledge_mark_checked": {
      const nothing = done && /^(?:Nichts zu markieren|Nothing to mark)/.test(text);
      return view({
        title: !result ? t.chat.forgeTools.knowledgeMarking : nothing ? t.chat.forgeTools.knowledgeMarkNothing : t.chat.forgeTools.knowledgeMarked,
        failedTitle: t.chat.forgeTools.knowledgeMarkFailed,
        ref: str(input, "id"),
        icon: "knowledge",
        tone: nothing ? "warning" : "accent",
        target: { kind: "knowledge", id: str(input, "id") },
      });
    }
    case "dev_environment":
      return view({
        title: result ? t.chat.forgeTools.devQueried : t.chat.forgeTools.devQuerying,
        failedTitle: t.chat.forgeTools.devQueryFailed,
        ref: null,
        icon: "dev",
        target: { kind: "devtools", section: "server" },
      });
    case "dev_control": {
      const target = DEV_TARGET[str(input, "target") ?? ""] ?? t.chat.forgeTools.devEnvironment;
      const action = DEV_ACTION[str(input, "action") ?? ""] ?? t.chat.forgeTools.devActionFallback;
      return view({
        title: `${target} ${result ? action.done : action.running}`,
        failedTitle: `${target} ${action.failed}`,
        ref: null,
        icon: "dev",
        target: { kind: "devtools", section: input.target === "database" ? "database" : "server" },
      });
    }
    case "dev_settings": {
      const read = /^(?:Dev-Einstellungen|Dev settings):/.test(text);
      // Names only: what a variable is set to stays in the details of the call.
      const names = [...(Array.isArray(input.env_set) ? input.env_set.map((v) => String(v).split("=")[0]!) : []), ...(Array.isArray(input.env_remove) ? input.env_remove.map(String) : [])];
      return view({
        title: !result ? t.chat.forgeTools.devSettingsSaving : read ? t.chat.forgeTools.devSettingsRead : t.chat.forgeTools.devSettingsSaved,
        failedTitle: t.chat.forgeTools.devSettingsFailed,
        ref: names.length ? names.join(", ") : (str(input, "env_from_file") ?? str(input, "dev_command") ?? str(input, "test_command")),
        icon: "dev",
        target: { kind: "devtools", section: "env" },
      });
    }
    case "forge_info":
    case "forge_control": {
      const ft = t.chat.forgeTools;
      const info = tool === "forge_info";
      const declined = done && /^(?:Abgelehnt|Declined):/.test(text);
      const area = str(input, "area");
      return view({
        title: info ? (result ? ft.infoRead : ft.infoReading) : !result ? ft.controlRunning : declined ? ft.controlDeclined : ft.controlDone,
        failedTitle: info ? ft.infoFailed : ft.controlFailed,
        ref: area && (ft.controlAreas[area] ?? area),
        icon: "forge",
        tone: declined ? "warning" : "accent",
        target: null,
      });
    }
    case "notify": {
      const urgent = input.urgent === true;
      return view({
        title: urgent ? t.chat.forgeTools.notifyUrgent : t.chat.forgeTools.notify,
        failedTitle: t.chat.forgeTools.notifyFailed,
        ref: str(input, "message"),
        icon: "notify",
        tone: urgent ? "warning" : "accent",
        target: null,
        hidden: done,
      });
    }
    case "list_projects": {
      const name = str(input, "name");
      const missing = done && /^(?:Kein Projekt|No project|Mehrere Projekte|Several projects)/.test(text);
      return view({
        title: !result ? t.chat.forgeTools.projectsLooking : missing ? t.chat.forgeTools.projectNotFound : name ? t.chat.forgeTools.projectLookedUp : t.chat.forgeTools.projectsListed,
        failedTitle: t.chat.forgeTools.projectsFailed,
        ref: name,
        icon: "projects",
        tone: missing ? "warning" : "accent",
        target: null,
      });
    }
    case "manage_projects": {
      const action = str(input, "action") ?? "update";
      const titles = t.chat.forgeTools.projectAdmin[action] ?? t.chat.forgeTools.projectAdmin.update!;
      const unchanged = done && /^(?:Nichts geändert|Nothing changed)/.test(text);
      const id = /^(?:Projekt-ID|Project ID): (\S+)$/m.exec(text)?.[1] ?? null;
      const adds = action === "create" || action === "import" || action === "clone";
      return view({
        title: !result ? titles.running : unchanged ? t.chat.forgeTools.projectUnchanged : titles.done,
        failedTitle: titles.failed,
        ref: str(input, adds ? "name" : "project") ?? str(input, "group") ?? str(input, "url") ?? str(input, "path"),
        icon: adds ? "projectAdd" : "projectEdit",
        target: { kind: "project", id },
      });
    }
    case "remove_project": {
      const declined = done && /^(?:Abgelehnt|Declined):/.test(text);
      return view({
        title: !result ? t.chat.forgeTools.projectRemoving : declined ? t.chat.forgeTools.projectRemoveDeclined : t.chat.forgeTools.projectRemoved,
        failedTitle: t.chat.forgeTools.projectRemoveFailed,
        ref: str(input, "project"),
        icon: "projectRemove",
        tone: declined ? "warning" : "accent",
        target: null,
      });
    }
    case "ask_provider":
    case "delegate_task": {
      const ft = t.chat.forgeTools;
      const name = providerName(input, text) ?? ft.otherProvider;
      const working = !result || IN_BACKGROUND.test(text);
      const ask = tool === "ask_provider";
      return view({
        title: ask ? (working ? ft.providerAsking(name) : ft.providerAnswered(name)) : working ? ft.providerWorking(name) : ft.providerFinished(name),
        failedTitle: ft.providerFailed(name),
        ref: str(input, "task")?.split("\n", 1)[0] ?? null,
        icon: "provider",
        provider: providerOf(input, text),
        target: null,
      });
    }
    case "generate_image": {
      const ft = t.chat.forgeTools;
      const name = providerName(input, text);
      const unsaved = done && /^(?:Nicht im Projekt gespeichert: |Not saved in the project: )/m.test(text);
      return view({
        title: !result || IN_BACKGROUND.test(text) ? ft.imageMaking(name) : unsaved ? ft.imageUnsaved : ft.imageMade(name),
        failedTitle: ft.imageFailed,
        ref: line(text, "(?:Gespeichert|Saved)") ?? str(input, "prompt"),
        icon: "image",
        provider: providerOf(input, text),
        tone: unsaved ? "warning" : "accent",
        target: null,
      });
    }
    case "start_agent":
      return view({
        title: result ? t.chat.forgeTools.agentStarted : t.chat.forgeTools.agentStarting,
        failedTitle: t.chat.forgeTools.agentStartFailed,
        ref: /Branch (\S+?),/.exec(text)?.[1] ?? str(input, "name"),
        icon: "agentStart",
        target: { kind: "agents" },
      });
    case "agent_status":
      return view({
        title: result ? t.chat.forgeTools.agentStatus : t.chat.forgeTools.agentStatusRunning,
        failedTitle: t.chat.forgeTools.agentStatusFailed,
        ref: str(input, "agent"),
        icon: "agentStatus",
        target: { kind: "agents" },
      });
    case "message_agent":
      return view({
        title: result ? t.chat.forgeTools.agentMessaged : t.chat.forgeTools.agentMessaging,
        failedTitle: t.chat.forgeTools.agentMessageFailed,
        ref: str(input, "agent"),
        icon: "agentMessage",
        target: { kind: "agents" },
      });
    case "finish_agent": {
      const discard = input.action === "discard";
      return view({
        title: discard ? (result ? t.chat.forgeTools.agentDiscarded : t.chat.forgeTools.agentDiscarding) : result ? t.chat.forgeTools.agentMerged : t.chat.forgeTools.agentMerging,
        failedTitle: discard ? t.chat.forgeTools.agentDiscardFailed : t.chat.forgeTools.agentMergeFailed,
        ref: str(input, "agent"),
        icon: discard ? "agentDiscard" : "agentMerge",
        target: { kind: "agents" },
      });
    }
    case "usage_status": {
      const reached = done && /^(?:Limit erreicht|Limit reached)/.test(text);
      return view({
        title: !result ? t.chat.forgeTools.usageQuerying : reached ? t.chat.forgeTools.usageLimitReached : t.chat.forgeTools.usageQueried,
        failedTitle: t.chat.forgeTools.usageFailed,
        ref: /^(?:5 Stunden|5 hours|Woche|Week): (\d+ ?%)/m.exec(text)?.[1] ?? null,
        icon: "usage",
        tone: reached ? "warning" : "accent",
        target: null,
      });
    }
    case "preview_screenshot": {
      const problems = done && PROBLEMS.test(line(text, "(?:Konsole|Console)") ?? "");
      return view({
        title: !result ? t.chat.forgeTools.screenshotTaking : problems ? t.chat.forgeTools.screenshotProblems : t.chat.forgeTools.screenshot,
        failedTitle: t.chat.forgeTools.screenshotFailed,
        ref: line(text, "(?:Adresse|Address)") ?? str(input, "url") ?? str(input, "path"),
        icon: "screenshot",
        tone: problems ? "warning" : "accent",
        target: { kind: "devtools", section: "server" },
      });
    }
    case "preview_console": {
      const summary = line(text, "(?:Zusammenfassung|Summary)");
      const problems = done && PROBLEMS.test(summary ?? "");
      return view({
        title: !result ? t.chat.forgeTools.consoleReading : problems ? t.chat.forgeTools.consoleProblems : t.chat.forgeTools.consoleRead,
        failedTitle: t.chat.forgeTools.consoleFailed,
        ref: summary ?? str(input, "url") ?? str(input, "path"),
        icon: "console",
        tone: problems ? "warning" : "accent",
        target: { kind: "devtools", section: "server" },
      });
    }
    case "preview_interact": {
      const total = Array.isArray(input.steps) ? input.steps.length : 0;
      const stopped = done ? /^(?:Abgebrochen nach Schritt|Stopped after step) (\d+) (?:von|of) (\d+)/m.exec(text) : null;
      return view({
        title: !result
          ? t.chat.forgeTools.stepsRunning(total)
          : stopped
            ? t.chat.forgeTools.stepFailed(stopped[1]!, stopped[2]!)
            : t.chat.forgeTools.stepsDone(total),
        failedTitle: t.chat.forgeTools.stepsFailed,
        ref: line(text, "Adresse") ?? str(input, "url") ?? str(input, "path"),
        icon: "interact",
        tone: stopped ? "warning" : "accent",
        target: { kind: "devtools", section: "server" },
      });
    }
    default:
      return view({ title: `FORGE: ${tool}`, failedTitle: t.chat.forgeTools.genericFailed(tool), ref: null, icon: "forge", target: null });
  }
}

export function forgeTargetLabel(target: ForgeTarget): string {
  if (target.kind === "knowledge") return target.id ? t.chat.forgeTools.openEntry : t.chat.forgeTools.openKnowledge;
  if (target.kind === "project") return target.id ? t.chat.forgeTools.openProject : t.chat.forgeTools.openProjects;
  return target.kind === "agents" ? t.chat.forgeTools.viewAgents : t.chat.forgeTools.openDevTools;
}
