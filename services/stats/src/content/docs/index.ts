import type { Locale } from "@/lib/i18n";
import type { DocPage } from "./types";
import agents from "./pages/agents";
import antigravity from "./pages/antigravity";
import automation from "./pages/automation";
import backup from "./pages/backup";
import blocklist from "./pages/blocklist";
import claudeCode from "./pages/claude-code";
import codex from "./pages/codex";
import composer from "./pages/composer";
import delegation from "./pages/delegation";
import design from "./pages/design";
import devTools from "./pages/dev-tools";
import extensions from "./pages/extensions";
import files from "./pages/files";
import firstSession from "./pages/first-session";
import git from "./pages/git";
import github from "./pages/github";
import installation from "./pages/installation";
import interfacePage from "./pages/interface";
import introduction from "./pages/introduction";
import knowledge from "./pages/knowledge";
import models from "./pages/models";
import notifications from "./pages/notifications";
import permissions from "./pages/permissions";
import phone from "./pages/phone";
import preview from "./pages/preview";
import privacy from "./pages/privacy";
import projects from "./pages/projects";
import providers from "./pages/providers";
import remote from "./pages/remote";
import report from "./pages/report";
import rules from "./pages/rules";
import search from "./pages/search";
import sessions from "./pages/sessions";
import settings from "./pages/settings";
import setup from "./pages/setup";
import shortcuts from "./pages/shortcuts";
import sync from "./pages/sync";
import templates from "./pages/templates";
import temporaryChat from "./pages/temporary-chat";
import troubleshooting from "./pages/troubleshooting";
import updates from "./pages/updates";
import usage from "./pages/usage";

const PAGES = {
  introduction,
  installation,
  setup,
  "first-session": firstSession,
  interface: interfacePage,
  sessions,
  composer,
  models,
  agents,
  delegation,
  templates,
  "temporary-chat": temporaryChat,
  providers,
  "claude-code": claudeCode,
  codex,
  antigravity,
  usage,
  projects,
  files,
  git,
  github,
  "dev-tools": devTools,
  preview,
  knowledge,
  automation,
  extensions,
  rules,
  permissions,
  blocklist,
  privacy,
  backup,
  sync,
  remote,
  phone,
  notifications,
  report,
  search,
  shortcuts,
  settings,
  design,
  updates,
  troubleshooting,
} satisfies Record<string, DocPage>;

export type DocSlug = keyof typeof PAGES;
export const DOCS: Record<DocSlug, DocPage> = PAGES;

/** The menu, in the order one gets to know FORGE; it also gives the order of "previous" and "next". */
export const DOC_GROUPS: ReadonlyArray<{ id: string; title: Record<Locale, string>; pages: readonly DocSlug[] }> = [
  { id: "start", title: { de: "Loslegen", en: "Get started" }, pages: ["introduction", "installation", "setup", "first-session", "interface"] },
  { id: "ai", title: { de: "Mit der KI arbeiten", en: "Work with the AI" }, pages: ["sessions", "composer", "models", "agents", "delegation", "templates", "temporary-chat"] },
  { id: "providers", title: { de: "Anbieter", en: "Providers" }, pages: ["providers", "claude-code", "codex", "antigravity", "usage"] },
  { id: "code", title: { de: "Projekte und Code", en: "Projects and code" }, pages: ["projects", "files", "git", "github", "dev-tools", "preview", "knowledge", "automation", "extensions", "rules"] },
  { id: "control", title: { de: "Kontrolle und Daten", en: "Control and data" }, pages: ["permissions", "blocklist", "privacy", "backup", "sync"] },
  { id: "everywhere", title: { de: "Von überall", en: "From anywhere" }, pages: ["remote", "phone", "notifications", "report"] },
  { id: "reference", title: { de: "Nachschlagen", en: "Reference" }, pages: ["search", "shortcuts", "settings", "design", "updates", "troubleshooting"] },
];

export const DOC_ORDER: readonly DocSlug[] = DOC_GROUPS.flatMap((g) => g.pages);

/** On the start of the docs and in the search before anything is typed. */
export const POPULAR: readonly DocSlug[] = ["installation", "first-session", "permissions", "agents", "remote", "troubleshooting"];

export function isDocSlug(value: string): value is DocSlug {
  return Object.hasOwn(PAGES, value);
}
