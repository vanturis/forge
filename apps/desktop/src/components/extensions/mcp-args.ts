/**
 * Arguments of an MCP server as one line and back. Quotes group words like in a shell, but a backslash
 * stays a backslash: Windows paths are full of them.
 */
export function joinArgs(args: string[]): string {
  return args.map(quote).join(" ");
}

function quote(arg: string): string {
  if (arg && !/[\s"']/.test(arg)) return arg;
  if (!arg.includes('"')) return `"${arg}"`;
  if (!arg.includes("'")) return `'${arg}'`;
  return arg
    .split('"')
    .map((part) => (part ? `"${part}"` : ""))
    .join(`'"'`);
}

export function splitArgs(line: string): string[] {
  const args: string[] = [];
  let arg: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    // A quote that is never closed is meant as the character itself.
    const end = ch === '"' || ch === "'" ? line.indexOf(ch, i + 1) : -1;
    if (end > 0) {
      arg = (arg ?? "") + line.slice(i + 1, end);
      i = end;
    } else if (/\s/.test(ch)) {
      if (arg !== null) args.push(arg);
      arg = null;
    } else arg = (arg ?? "") + ch;
  }
  if (arg !== null) args.push(arg);
  return args;
}
