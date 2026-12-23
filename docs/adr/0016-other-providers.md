<img src="../../.github/assets/flags/gb.svg" height="14" alt=""> English · <a href="0016-andere-anbieter.de.md"><img src="../../.github/assets/flags/de.svg" height="14" alt=""> Deutsch</a>

# ADR 0016: Other AI providers as Claude's helpers

Date: 2026-12-23 · Status: accepted

## Goal

The user says "Use Codex for that" or "Make me an image" in the chat, and Claude passes the work on. First with
Antigravity (Google) and Codex (OpenAI), over the user's subscriptions.

## Decisions

- **Claude leads, others help.** Claude gets three tools: `ask_provider` (read only), `delegate_task` (may change files
  in the session's folder) and `generate_image`. There are no sessions of their own with other providers yet:
  approvals, history, subagents and context are tied to Claude Code.
- **Reading and writing are two tools**, not a switch. Profiles and approvals then work without a special case:
  reading runs unasked, writing asks in Safe and Balanced.
- **Only the official, unmodified programs** (`agy`, `codex`), with the user's sign-in. FORGE reads no credentials.
  Google allows this explicitly ("calling it as a tool or subagent from another harness", terms and FAQ, read on
  2026-12-23). OpenAI recommends an API key for automation and says nothing about the plan; the settings say so.
- **Off until the user switches it on:** project content then goes to Google or OpenAI. The setting applies to this
  computer only and is not synced.
- **Protection by the programs themselves**, measured instead of assumed: `agy --mode plan` still changed files, so
  FORGE sets deny rules for each run. Codex runs in its sandbox, on Windows in the one that needs no administrator.
  FORGE never switches the protection off, not even in the Autonomous profile.
- **Images over the subscription**, without an API key. Neither program reports the image in its output, FORGE takes it
  from the conversation's folder. A daily limit protects the plan.

## The way to sessions of their own

`packages/sidecar/src/providers/types.ts` turns the output into common events (text, step, file, denied, end). For
sessions with approvals, `agy acp` and `codex app-server` would be the candidates.
