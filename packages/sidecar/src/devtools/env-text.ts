const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/;

/** Name of the variable a line of .env text sets; null for comments and the rest. */
export const envName = (line: string): string | null => ENV_LINE.exec(line)?.[1] ?? null;

export function envNames(text: string): string[] {
  return text.split(/\r?\n/).flatMap((l) => envName(l) ?? []);
}

/** Sets a variable in .env text: replaces its line or appends one. */
export function setEnvLine(text: string, name: string, line: string): string {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => envName(l) === name);
  if (i >= 0) lines[i] = line;
  else {
    while (lines.length && !lines.at(-1)!.trim()) lines.pop();
    lines.push(line);
  }
  return `${lines.join("\n")}\n`;
}

export function removeEnvLine(text: string, name: string): string {
  return text
    .split(/\r?\n/)
    .filter((l) => envName(l) !== name)
    .join("\n");
}

/** Every variable of `from` taken over into `text`, comments left out. */
export function mergeEnv(text: string, from: string): string {
  return from.split(/\r?\n/).reduce((env, line) => {
    const name = envName(line);
    return name ? setEnvLine(env, name, line.trim()) : env;
  }, text);
}

/** A line for .env text; quoted where the bare value would be read differently (parseDotenv). */
export function envLine(name: string, value: string): string {
  if (!/[\s#"'`]/.test(value)) return `${name}=${value}`;
  return `${name}="${value.replace(/\r?\n/g, "\\n").replace(/"/g, '\\"')}"`;
}
