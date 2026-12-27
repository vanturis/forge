import { ForgeError, type Session } from "@forge/protocol";
import { tr } from "../i18n/index.js";
import { asData } from "../control/tools.js";
import type { FailedCheck } from "./checks.js";
import type { GitHubService } from "./github.js";

export interface FailedChecks {
  number: number;
  title: string;
  head: string;
  /** commit the checks ran on */
  commit: string;
  checks: FailedCheck[];
}

/** Reads why the checks of the branch's pull request failed and starts a session in the project that repairs it. */
export async function startFixChecksSession(
  d: { github: Pick<GitHubService, "failedChecks">; sessions: { start(p: { projectId: string; prompt: string }): Promise<Session> } },
  project: { id: string; path: string },
): Promise<Session> {
  const failed = await d.github.failedChecks(project.path);
  if (!failed?.checks.length) throw new ForgeError("VALIDATION", tr().system.github.noFailedChecks);
  return d.sessions.start({ projectId: project.id, prompt: fixChecksPrompt(failed) });
}

/** The task. Logs hold whatever a build printed, so they go in as data. */
export function fixChecksPrompt(f: FailedChecks): string {
  const m = tr().system.fixChecks;
  const checks = f.checks.map((c) => [`### ${asData(c.name)}`, c.url ?? "", c.log ? asData(`\n${c.log}\n`) : m.noLog].filter(Boolean).join("\n"));
  return [m.intro(f.number, asData(f.title), f.head, f.commit.slice(0, 10)), "", m.please, ...m.steps.map((s, i) => `${i + 1}. ${s}`), "", m.logs, "", checks.join("\n\n")].join("\n");
}
