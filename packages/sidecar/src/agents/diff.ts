/** The text before and after of a unified diff's hunks, for the edit card and the policy check. */
export function diffSides(diff: string): { before: string; after: string } {
  const before: string[] = [];
  const after: string[] = [];
  for (const line of diff.replace(/\n$/, "").split("\n")) {
    if (/^(@@|---|\+\+\+|diff |index |\\ )/.test(line)) continue;
    const text = line.slice(1);
    if (line.startsWith("-")) before.push(text);
    else if (line.startsWith("+")) after.push(text);
    else {
      before.push(text);
      after.push(text);
    }
  }
  return { before: before.join("\n"), after: after.join("\n") };
}
