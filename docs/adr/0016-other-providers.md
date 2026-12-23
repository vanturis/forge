<img src="../../.github/assets/flags/gb.svg" height="14" alt=""> English · <a href="0016-andere-anbieter.de.md"><img src="../../.github/assets/flags/de.svg" height="14" alt=""> Deutsch</a>

# ADR 0016: Other AI providers: helping Claude and leading sessions

Date: 2026-12-23 · Status: accepted

## Goal

The user says "Use Codex for that" or "Make me an image" in the chat, and Claude passes the work on. First with
Antigravity (Google) and Codex (OpenAI), over the user's subscriptions.

## Decisions

- **Claude leads, others help.** Claude gets three tools: `ask_provider` (read only), `delegate_task` (may change files
  in the session's folder) and `generate_image`. Several jobs of one answer run at the
  same time, in one folder too: each card only shows its own changes, a file both changed is named.
- **Reading and writing are two tools**, not a switch. Profiles and approvals then work without a special case:
  reading runs unasked, writing asks in Safe and Balanced.
- **Only the official, unmodified programs** (`agy`, `codex`), with the user's sign-in. FORGE reads no credentials.
  Google allows this explicitly ("calling it as a tool or subagent from another harness", terms and FAQ, read on
  2026-12-23). OpenAI recommends an API key for automation and says nothing about the plan; the settings say so.
- **Off until the user switches it on:** project content then goes to Google or OpenAI. The setting applies to this
  computer only and is not synced.
- **Protection by the programs themselves**, measured instead of assumed: `agy --mode plan` still changed files, so
  FORGE sets deny rules for each run. Codex runs in its sandbox, on Windows in the one that needs no administrator.
  For work Claude hands on, FORGE
  never switches the protection off, not even in the Autonomous profile.
- **Images over the subscription**, without an API key. Neither program reports the image in its output, FORGE takes it
  from the conversation's folder.

## Sessions other providers lead

- **One interface, several programs.** A session talks to `RuntimeSession`. Claude Code is one implementation, `agents/agent-session.ts`
  the other. It emits the messages of Claude Code's SDK, so timeline, cards, approvals, tests, auto-commit and phone need no
  second path.
- **A driver per protocol**, not per vendor: `codex-driver.ts` for `codex app-server`, `acp-driver.ts` for the Agent Client
  Protocol (`agy acp`). Another program that speaks ACP is one line in `agents/index.ts` and an adapter in `providers/`.
- **Permanent connections instead of one-off calls:** only they ask before edits and commands, stream text and can be
  stopped or continued. `agy --mode plan` and `codex exec` cannot ask anybody.
- **Who leads is fixed at the start** (`sessions.agent`). A conversation cannot move to another program.
- **Only with Claude Code:** branching, rewinding, editing a message, slash commands, FORGE's own tools (they are an MCP server
  inside the process of Claude Code's SDK), handing work on, Remote Control and continuing after a limit. The interface
  hides them, the sidecar refuses them.
- **Models and efforts come from the programs** and are kept for a day. FORGE has no list of its own.
- **Usage** comes from `codex app-server` (`account/rateLimits/read`) and `agy usage --json`. Google does not name the plan there.
- **Tokens of other providers** do not count towards Claude's statistics.
