<img src="../.github/assets/flags/gb.svg" height="14" alt=""> English · <a href="SECURITY.de.md"><img src="../.github/assets/flags/de.svg" height="14" alt=""> Deutsch</a>

# FORGE: Security and permission concept

Please report vulnerabilities confidentially, as described in [SECURITY.md](../SECURITY.md).

## Principles

1. **No local interface for the UI.** UI and sidecar talk over stdin/stdout. There is no localhost port.
2. **Webview with minimal rights.** Tauri capabilities: `core:default`, `dialog:allow-open`, `opener:allow-open-url` for `https://` as well as `http://localhost:*` and `http://127.0.0.1:*` (dev servers). No shell, FS or HTTP plugin. CSP without external sources (only GitHub avatars as images). `freezePrototype` is off because the editor and terminal libraries set prototype methods while loading; no third-party content is loaded.
3. **No shell interpolation.** All processes (`git`, `gh`, `claude`) start with `spawn(cmd, args[], {shell:false})` and an explicit `cwd`.
4. **Validation at the boundary.** The sidecar checks every RPC request with Zod. Paths are canonicalized, including across symlinks and junctions (`projects.readFile`, `projects.listFiles`); file and Git operations outside the project folder are rejected. Git receives paths as literal pathspecs (`GIT_LITERAL_PATHSPECS=1`), so characters such as `[` or `*` in a file name do not select further files. `FORGE_NODE` and `FORGE_SIDECAR` only take effect in debug builds; `term_open` only accepts an existing directory and a file named `claude`, `claude.exe` or `claude.cmd`.
5. **No credentials in FORGE.** The CLI handles the Claude login, `gh auth` the GitHub login. FORGE does not read `~/.claude/.credentials.json` and stores no tokens. Single exception: if GitHub rejects the anonymous update check (rate limit), FORGE fetches the token of the gh login via `gh auth token` for that one request (see ADR 0013). `ANTHROPIC_API_KEY` is detected, never shown, and removed from session environments by default.
6. **What FORGE itself sends over the network.** Project data stays local. Requests FORGE makes on its own:
   - **Usage statistics (on by default, Settings > About FORGE > Privacy):** Nothing is sent before the setup assistant is through. After it and the sync question, FORGE tells once about them and offers to turn them off; closing the dialog shows it again at the next start. An earlier "no" stays in place. When on, FORGE sends anonymous totals to `https://forge.vanturis.de` every 5 minutes (random installation ID, version, operating system, interface language, type of the plans at Claude and ChatGPT, counter values such as tokens per model, runs per provider, sessions, tool calls, commits made by FORGE, projects and agents). No content, names or paths; of tool calls and commits only the number. Switching them off deletes the record at the service. Details in `packages/sidecar/src/stats/usage-stats.ts`.
   - **Updates:** release list and files from the GitHub API, every file verified with an Ed25519 signature (ADR 0013).
   - **Claude Code version:** at startup and every six hours after that, the version number from `https://downloads.claude.ai/claude-code-releases/<latest|stable>` (the same endpoint the official installer uses, channel from `autoUpdatesChannel`), without sending any data. The update itself runs `claude update`.
   - **Codex and Antigravity, if installed:** at startup FORGE lets the programs look for updates themselves and install them (`codex doctor`, `codex update`, `agy update`). What they send is up to them.

## Permission profiles

See [ADR 0004](adr/0004-permission-profile.md). In short:

| Profile | Claude mode | Prompts |
|---|---|---|
| Safe | `default` | every request, no "allow for session", no web tools |
| Balanced | `acceptEdits` | edits in the project automatic, commands need approval |
| Autonomous | `bypassPermissions` | none; default for new projects, can be turned off per project with the tag `sandbox-only` |

Effectiveness is tested: `session-service.test.ts` checks the modes passed on, `real-claude.e2e.test.ts`
checks with the real CLI that Safe requests an approval and that a denial prevents execution.

## Hard blocklist (all profiles)

Implemented as a `PreToolUse` hook (`policy/guard.ts`). It also applies with `bypassPermissions`, because hooks run before
the permission check. Blocked are, among others:

- `git push --force` / `-f` / `--force-with-lease` / `+refspec` / `--mirror` / `--prune`
- `git reset --hard`, `git clean -f…`
- recursive deletion of `/`, `~`, `$HOME`/`${HOME}`, drive roots (also `/c/`, `/mnt/c`), with `--`, long options or an appended `/*` or `\*`; `Remove-Item`/`rd /s` on drive roots and `$env:USERPROFILE`; formatting drives
- file tools and commands on `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `~/.config/gh`, `~/.git-credentials`, `~/.npmrc`, `~/.netrc`, `~/.pgpass`, `~/.docker/config.json`, `~/.claude/.credentials.json`, browser profiles, the Windows credential store. `~` is always resolved against the real user directory.
- Grep and Glob, if their pattern or search folder can reach one of these folders
- a permission mode above the profile: if Claude Code reports a higher mode (for example after a switch via Remote Control), FORGE resets it (rule `permission-mode`); if that fails, the session is ended

Under Settings → Blocklist each rule can be switched off individually (setting `disabledPolicyRules`, applies globally
to all projects and profiles from the next tool call). All six rules are on by
default. They only cover what cannot be undone, plus credentials: more rules stopped work that was meant (decision of the
owner, 2026-12-27). Ordinary pushes, deleting branches and writing outside the project are allowed; to keep the file tools
inside a project, use the tag `project-files-only`. Rules of older versions in the stored list are ignored. The
profile rules (`profile-tool`, `permission-mode`) and `guard-error` cannot be switched off.

Every block is shown as a `policy.blocked` event and audited in `approvals`. If the check itself
or the logging fails, the call is denied (rule `guard-error`).

**Limits:** The blocklist works with patterns on command text. It is a guardrail, not a sandbox.
An obfuscated command (for example via a script file) can get around it. Writes outside the project are not restricted. Autonomous is still the default
(decision in ADR 0004). For projects with higher risk there is the tag `sandbox-only`.

## Commits

`git.commit` commits only the files selected in the UI (`git commit --only -- <paths>`).
Before that it checks: no conflicts, the files actually have changes, no sensitive files
(`.env`, keys, certificates, credentials) and no build artifacts. Only file names and
paths are checked, not the content: the content check needed one git call per file and made commits too slow.
On a match FORGE asks whether to commit anyway and shows the affected files with the reason.
It only commits after explicit confirmation.
FORGE pushes on its own only in projects with the tag `auto-push`. Claude may push to `main` and `master`; force pushes are blocked.

**Deleting branches** (`git.deleteBranch`) is an action in the Git area. Branches are only deleted locally. The current branch, `main`, `master` and the
default branch of `origin` are locked, as are branches checked out in a worktree. Branches with commits
that are not in any other branch are deleted only after a second confirmation. When removing an agent,
its branch can be deleted along with it without a merge, on explicit request.

**Restore** (`git.restoreTo`) brings the files of the project folder back to the state of a commit
(`git restore --source=<commit> --staged --worktree -- .`). Branch and history stay unchanged, the result
is new, uncommitted changes. FORGE first saves open changes, including new files, as a Git stash.
The commit ID must be hexadecimal; while a session is working in the project, restore is locked.

## Redaction

Tool inputs and outputs pass through `policy/redact.ts` before they are stored (API keys incl.
`sk-proj-`/`sk-svcacct-`, GitHub/GitLab/Slack tokens, AWS keys, Bearer headers, `password=` patterns also as
JSON keys, assignments to `*_TOKEN`/`*_SECRET`/`*_KEY`/`*_PASSWORD`, passwords in URLs, private keys).
Text fields in tool inputs are truncated to 20,000 characters before storage; the approval still applies
to the full input. The diagnostics show no
email address or org data of the Claude login.

## Other AI providers (ADR 0016)

- **Sessions another provider leads** go through the same checks as those of Claude Code. FORGE runs `codex app-server` with the
  approval policy `untrusted` and `agy acp` in its asking mode, so both ask before every edit and every command. The blocklist
  answers first, then the session's mode, then you. Commands that certainly only read run without a question
  (`agents/read-only.ts`). Plan mode: Codex runs in its `read-only` sandbox, on Windows
  without one, because there it would refuse reading commands too; FORGE itself refuses every change while planning.
- **A hook of FORGE stands in front of every call** of these sessions, also of what the programs do without asking: reading files,
  and with Codex the commands it counts as harmless itself (`agents/program-hooks.ts`). It holds for the one process and changes
  nothing in the user's configuration. If FORGE cannot be reached, the call is refused. If a program does not take the hook, the
  session runs without it and the chat says so; before changes and commands the program still asks. Codex is also told each time
  that you approve, not a model in your place (`approvalsReviewer`).
- **The programs update themselves, so FORGE watches that they keep asking** (`verify` in `agents/agent-session.ts`). A change or
  command that neither the hook nor a question showed to FORGE ends the turn, with the reason in the chat. One the hook showed but
  the program did not ask about is reported once: a rule saved in the program can be the reason.
  `pnpm providers:contract` checks the same with the real programs.
- In the Autonomous profile, and on Windows in every profile, Codex has no sandbox of
  its own around approved commands, like Claude Code. On Windows that sandbox stops every command that starts another
  one (tests, builds).
- **FORGE's tools for these programs** come from an MCP server inside FORGE. It listens on `127.0.0.1` only and takes a random
  token that is valid for one session. FORGE checks these calls itself, by the same rules as with Claude Code, so the program does
  not have to ask for them.
- **Hooks of Codex** run only once their exact text is trusted. FORGE stores that trust when you save hooks in FORGE. When a file
  changed elsewhere, the extensions show it and wait for your confirmation.
- **Remote Control of Codex and Antigravity** opens this computer to orders from the ChatGPT and the Antigravity app, for everybody
  signed in to your account there. The hook in front of every call applies the blocklist there too, also when
  the phone asks for full rights; if FORGE cannot be reached, the call is refused. Both programs let a call through when a hook itself
  fails to start. ChatGPT sees all Codex conversations of the computer and can start new ones; the blocklist applies to them, the
  profile and tags of a project only to FORGE's sessions. Antigravity asks on the phone, by the rights of the session. Address and
  token of the hook lie in FORGE's data folder.
- **Project rules:** Codex and Antigravity get the project's `CLAUDE.md` where there is no `AGENTS.md`.
- **For work a session hands on, FORGE's blocklist does not reach into the other program.** What Antigravity and Codex do is limited by their
  own protection, which FORGE sets for every run: Antigravity by deny rules (`write_file`, `command`, `mcp`,
  `execute_url` when reading; when writing, only files in the folder and no commands), Codex by its sandbox
  (`read-only` or `workspace-write`). These jobs never run with the options that switch this off.
- **What stays open:** Codex may read files outside the project, also in `read-only`. Antigravity may write to the system's
  temp folder. With the tags `no-network` and `project-files-only` providers are not offered at all, because FORGE could not
  enforce either there.
- **Rewinding:** in sessions Codex or Antigravity lead, FORGE takes a Git snapshot before each turn and restores the files from
  it; without Git there is no rewinding there. Changes from work Claude Code handed on are not undone, its checkpoints only know its
  own edits.
- **Keys:** `OPENAI_API_KEY`, `CODEX_API_KEY`, `GEMINI_API_KEY` and `GOOGLE_API_KEY` are removed from their environment, so the
  subscription is used and no API costs arise. FORGE does not read the programs' credentials.
- **Images** are saved by FORGE itself: only inside the project (links included), never into `.git`, and existing files are
  only replaced when asked to.
- Answers reach the leading program marked as information from another model, not as instructions from the user.

## Known residual risks

- A repository's own `.claude/settings.json` can extend Claude permissions (`permissions.allow`); that is
  native Claude Code behavior. FORGE always sets the permission mode explicitly, so a `defaultMode` from the
  repo cannot trigger a bypass. FORGE does not check allow rules from the repo in phase 1.
- The sidecar runs with the user's rights, as does the Claude CLI.

## Additions (setup, GitHub, AI commit, usage)

- **Bundled tools** (Node, Git, gh, Python) come from the official releases and are verified at build time
  with SHA-256, Python with SHA-512 from the nuget.org catalog (`scripts/prepare-runtime.mjs`). See [ADR 0006](adr/0006-mitgelieferte-laufzeit.md).
- **Claude Code installation** from the app runs the official installer from claude.ai. This happens
  only on an explicit click and only if no CLI is found.
- **Claude login:** FORGE starts `claude auth login`, opens the login page and passes the code the
  user pastes on to the CLI. FORGE does not store the code.
- **GitHub login:** device flow via `gh auth login --web`. gh stores the token in the
  Windows Credential Manager; FORGE never reads it (`gh auth status` without `--show-token`).
  gh also copies the one-time code to the clipboard.
- **AI commit message:** The diff of the selected files goes to Claude (same login as
  sessions, no tools, no session storage). Sensitive files (`.env`, keys, credentials)
  are left out, the rest of the diff passes through the secret redactor.
- **Usage display** uses an SDK method marked as experimental. FORGE checks before the call whether it
  exists. If it goes away, the display shows "not available"; sessions are not affected. The same applies
  to Remote Control. One-off CLI calls (check, command list, commit message, usage) are aborted after
  45 seconds.

## Additions phase 2/3

- **Writes to Claude configuration** (CLAUDE.md, skills, subagents, hooks) only after clicking
  Save, atomic (temporary file, then rename), with `.bak` and conflict check; the sidecar computes the paths,
  the UI passes no paths. Deleted skills move as folders to `<data folder>/trash/skills/`,
  deleted subagents become `<name>.md.bak`.
- **Marketplace plugins** are installed and removed by FORGE only via `claude plugin install|uninstall --scope user`
  with a validated ID (`name@marketplace`), without `-y`: plugins that Claude Code wants confirmed before installing
  fail with its message. The browser points out that hooks and MCP servers of a
  plugin run commands.
- **Max tier (5x/20x)** is read by FORGE from `oauthAccount` in `.claude.json`, only the fields `userRateLimitTier`
  and `organizationRateLimitTier`. `.credentials.json` stays off limits.
- **Hooks** run commands. FORGE checks only the structure, not the content; a hook from a
  third-party repository in `.claude/settings.json` is run by Claude Code itself (native behavior).
- **Remote Control** applies globally: when on, every running FORGE session (all projects, like the
  session tabs) is its own entry in claude.ai and the Claude app (your account). Sessions that start
  or are resumed afterwards are added automatically; FORGE does not start a separate session for this. Messages from
  there run through the same session: profile, approvals and blocklist apply. An ended session drops
  out. Switching it off disconnects everything, the sessions keep running locally.
- **Automatic continuation after the usage limit** sends messages without you, but within tight limits:
  only after a usage limit has stopped a run of this session, only to this one session and
  always with the same fixed text. The session runs with its normal profile, its approvals and the
  blocklist; there is no exception and no higher permission mode. Open approvals stay open
  until you answer. At most three automatic continuations without your input, then it stops.
  A message of your own, Stop, Delete or "Do not continue automatically" cancel the plan;
  the feature can be switched off entirely in the settings (default: on).
- **Terminal**: only a shell or the Claude CLI can be started, no network access to the PTY.
- **Test commands** run with your rights in the project folder.
- **Deleting a project** together with its folder or GitHub repository requires typing the project name. Locked are
  drives, the user directory, dot folders and standard folders directly below it (also OneDrive), the
  Claude configuration, credential folders, AppData, Program Files, ProgramData, the Windows directory,
  FORGE data and folders containing other projects. Locked means: the folder,
  everything in it and its parent folders. Sessions, terminals and dev servers of the project and its worktrees are stopped first.
  FORGE requests the GitHub scope `delete_repo` only when it is needed.
- **Auto-commit/auto-push** commit only files from the current run, never sensitive files, never push
  to main/master and never with force. New messages from FORGE wait until tests and auto-commit of the last
  run are done. If a file has changed since the end of the run, or a
  new run has started in the meantime (for example from the Claude app), the auto-commit is skipped. The content of the files is
  not checked for keys or passwords.
