/** Anything that redirects, substitutes, runs in the background or builds a command at run time. */
const NOT_PLAIN = /[<>&`$(){}@\r\n]|\\\\/;
const READERS = /^(?:get-content|get-childitem|get-item|get-location|select-string|select-object|measure-object|sort-object|test-path|resolve-path|cat|type|ls|dir|gc|gci|pwd|head|tail|wc|grep|rg)(?:\s|$)/i;
const GIT_READERS = /^git\s+(?:status|diff|log|show|ls-files|rev-parse|blame)(?:\s|$)/;
/** Options of the readers above that write a file or start a program. */
const SIDE_EFFECTS = /(?:^|\s)(?:--pre(?:-glob)?|--hostname-bin|--output(?:-directory)?|--ext-diff|--textconv|-o)(?:[=\s]|$)/i;

/**
 * True for a command that certainly only reads, which Claude Code runs without asking as well. Everything
 * it does not know counts as more: then FORGE asks. The policy has checked the command before.
 */
export function readsOnly(command: string): boolean {
  const c = command.trim();
  if (!c || NOT_PLAIN.test(c) || SIDE_EFFECTS.test(c)) return false;
  return c.split(/[;|]/).every((part) => READERS.test(part.trim()) || GIT_READERS.test(part.trim()));
}
