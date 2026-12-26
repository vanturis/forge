/** A check of a pull request as `gh pr view --json statusCheckRollup` tells it: a job of GitHub Actions, or the status of another service. */
export interface CheckEntry {
  /** jobs */
  name?: string | null;
  workflowName?: string | null;
  conclusion?: string | null;
  status?: string | null;
  detailsUrl?: string | null;
  /** statuses of other services */
  context?: string | null;
  state?: string | null;
  targetUrl?: string | null;
}

/** A failed check, with the part of its log that says why; null: it has no log GitHub could give. */
export interface FailedCheck {
  name: string;
  url: string | null;
  log: string | null;
}

export const checkFailed = (c: CheckEntry): boolean => /FAILURE|ERROR|CANCELLED|TIMED_OUT/i.test(c.conclusion || c.state || "");
export const checkPending = (c: CheckEntry): boolean => /PENDING|QUEUED|IN_PROGRESS|EXPECTED/i.test(c.status || c.state || "") && !c.conclusion;

export function checkName(c: CheckEntry): string {
  const name = c.name || c.context || "?";
  return c.workflowName ? `${c.workflowName} / ${name}` : name;
}

/** Path of the log in GitHub's API for a job of GitHub Actions; null for everything else. */
export function jobLogPath(url: string | null | undefined): string | null {
  const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/actions\/runs\/\d+\/job\/(\d+)/.exec(url ?? "");
  return m ? `repos/${m[1]}/${m[2]}/actions/jobs/${m[3]}/logs` : null;
}

// eslint-disable-next-line no-control-regex -- the colors of a terminal
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const TIMESTAMP = /^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/;

/** The end of a text, from the start of a line on. */
function tail(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(-max);
  return `…\n${cut.slice(cut.indexOf("\n") + 1)}`;
}

/**
 * What of a job's log says why it failed. A log is long, and its end is only the cleaning up: of each failed step
 * its command and the last lines before the error. The first failed step matters most, the others often fail
 * because of it, so it is the one that stays when `max` characters are not enough for all.
 */
export function failurePart(log: string, max: number): string {
  const lines = log.split(/\r?\n/).map((l) => l.replace(TIMESTAMP, "").replace(ANSI, "").trimEnd());
  const steps: string[][] = [];
  let step: string[] = [];
  let failed = false;
  /** inside the group that lists the shell and environment of a step */
  let header = false;
  const close = () => {
    if (failed) steps.push(step);
    step = [];
    failed = false;
  };
  for (const line of lines) {
    if (line.startsWith("##[group]Run ")) {
      close();
      header = true;
      step.push(`$ ${line.slice("##[group]Run ".length)}`);
    } else if (line === "##[endgroup]") header = false;
    else if (line.startsWith("##[error]")) {
      failed = true;
      step.push(line.slice("##[error]".length));
    } else if (line.startsWith("Post job cleanup.")) close();
    else if (!header && line) step.push(line.replace(/^##\[\w+\]/, ""));
  }
  close();
  // Cancelled or broken off: no step names an error.
  if (!steps.length) return tail(lines.filter(Boolean).join("\n"), max);
  const out: string[] = [];
  let left = max;
  for (const [command, ...rest] of steps) {
    const room = left - command!.length - 1;
    if (room < 200 && out.length) break;
    const text = `${command}\n${tail(rest.join("\n"), Math.max(200, room))}`;
    out.push(text);
    left -= text.length;
  }
  return out.join("\n\n");
}
