import type { PermissionMode, SlashCommand } from "@forge/protocol";
import type { CodexHub } from "./codex-hub.js";
import type { ForgeMcpAccess } from "./forge-mcp-server.js";
import type { ToolImage } from "./tool-images.js";

/** What a program needs to know for a conversation. */
export interface DriverOptions {
  program: string;
  cwd: string;
  env: Record<string, string>;
  home: string;
  platform: NodeJS.Platform;
  model: string | null;
  effort: string | null;
  /** for the helpers the program starts by itself */
  subagentEffort: string | null;
  mode: PermissionMode;
  fast: boolean;
  /** the program's own conversation to go on with */
  resume: string | null;
  /** the arguments that put FORGE's check in front of every call; worked out before the program starts */
  hookArgs?: () => Promise<string[]>;
  /** Remote Control is on: Codex runs together with the other sessions, where the phone finds it */
  hub?: CodexHub | null;
}

/** What FORGE adds to the program for a conversation. */
export interface DriverExtras {
  /** FORGE's tools as an MCP server; FORGE decides there itself, so the program need not ask about them */
  mcp: ForgeMcpAccess | null;
  /** goes to the program's system instructions, so it outlasts a compaction */
  instructions: string;
  /** with `resume`: only what came before this message of the user; the program may throw CannotGoBack */
  before: string | null;
}

export interface DriverPrompt {
  text: string;
  /** what FORGE adds to the user's text; stays apart, because a command has to come first */
  notes?: string[];
  /** FORGE's id of the message, for going back to it later */
  uuid?: string;
  images: Array<{ data: string; mimeType: string }>;
}

export interface TurnUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface TurnEnd {
  ok: boolean;
  interrupted?: boolean;
  error?: string | null;
  /** the plan's usage limit stopped it */
  limit?: boolean;
  usage?: TurnUsage | null;
}

export interface ToolRequest {
  /** the call it is about; its card may not be shown yet */
  toolUseId: string;
  kind: "edit" | "command" | "other";
  name: string;
  input: Record<string, unknown>;
  reason?: string | null;
  /** the program itself found that the command only reads; Claude Code does not ask for these either */
  readOnly?: boolean;
  /** the phone answered first */
  signal?: AbortSignal;
}

/** A command that goes on after its turn, by the call that started it. */
export interface BackgroundCommand {
  id: string;
  command: string;
}

/** The end of what a background command printed. */
export interface TaskOutput {
  output: string;
  totalBytes: number;
  truncated: boolean;
}

export interface DriverQuestion {
  id: string;
  header: string;
  question: string;
  options: Array<{ label: string; description: string }>;
}

/** What a driver reports, in words of FORGE's chat. Tools carry the names of Claude Code, so policy and cards treat them alike. */
export interface DriverHost {
  /** another piece of an answer; `textEnd` closes it with the whole text */
  textDelta(id: string, delta: string): void;
  /** `parent`: said or done by a subagent, the call that started it */
  textEnd(id: string, text: string, parent?: string): void;
  /** `delta`: another piece of the thought, where the program shows it */
  thinking(id: string, delta?: string): void;
  /** what the answer just written really took, thinking included; for programs that say so during the turn */
  output(tokens: number, parent?: string): void;
  tool(toolUseId: string, name: string, input: Record<string, unknown>, parent?: string): void;
  toolEnd(toolUseId: string, text: string, isError: boolean, images?: ToolImage[], parent?: string): void;
  /** commands the turn left running; their calls get no other result */
  background(commands: BackgroundCommand[]): void;
  backgroundEnd(id: string, status: "completed" | "failed" | "stopped", durationMs: number | null): void;
  /** an image the program made, as a file */
  image(toolUseId: string, file: string, prompt: string): void;
  todos(items: Array<{ content: string; status: "pending" | "in_progress" | "completed" }>): void;
  context(used: number, size: number): void;
  compacted(trigger?: "manual" | "auto"): void;
  retry(error: string): void;
  /** a message from the phone; it starts a turn, or goes into the running one */
  outsideMessage(uuid: string, text: string): void;
  /** the turn a message from the phone had started is over */
  outsideEnd(end: TurnEnd): void;
  /** false: refused, by the policy, the mode or the user */
  approve(req: ToolRequest): Promise<boolean>;
  /** the user's answers by question id; null when declined */
  ask(questions: DriverQuestion[]): Promise<Record<string, string> | null>;
  /** an MCP server of the user asks for input; the answer in MCP's words */
  elicit(q: { serverName: string; mode: "form" | "url"; message: string; url?: string; schema?: Record<string, unknown> }): Promise<{ action: "accept" | "decline" | "cancel"; content?: Record<string, unknown> }>;
  exit(error: Error | null): void;
}

/** One conversation with another provider's program. FORGE asks for one turn at a time. */
export interface AgentDriver {
  /** the program takes CLAUDE.md as its rules where there is no AGENTS.md */
  readonly readsClaudeMd?: boolean;
  /** it asks before every command; the others run what they take for harmless without a word */
  readonly asksEveryCommand?: boolean;
  /** connects and opens the conversation */
  open(extras: DriverExtras): Promise<{ conversationId: string; model: string | null }>;
  prompt(p: DriverPrompt): Promise<TurnEnd>;
  /** adds to the running turn; false when the program cannot (now), the message then waits for the next turn */
  steer(p: DriverPrompt): Promise<boolean>;
  /** ends the running turn, also one the program has not confirmed yet */
  interrupt(): Promise<void>;
  setModel(model: string): Promise<void>;
  setEffort(effort: string | null): Promise<void>;
  setMode(mode: PermissionMode): Promise<void>;
  /** faster answers for more usage; false when the program has no such thing */
  setFast(on: boolean): Promise<boolean>;
  /** shortens the conversation to a summary, as a turn of its own */
  compact(): Promise<TurnEnd>;
  /** answered from the conversation without becoming part of it, also while a turn runs */
  side(question: string, signal?: AbortSignal): Promise<string | null>;
  commands(): Promise<SlashCommand[]>;
  /** takes up changed servers and skills; false when only a new start does */
  reload(): Promise<boolean>;
  /** stops one background command; missing where the program gives no access to them */
  stopTask?(id: string): Promise<void>;
  taskOutput?(id: string): TaskOutput;
  /** the title in the program's own list */
  rename?(title: string): Promise<void>;
  /** conversations made for side questions that the program did not remove itself */
  leftovers?(): string[];
  /** the id under which the program shows a call of FORGE's tools, where the call itself does not name it */
  callIdOf?(name: string, args: Record<string, unknown>): string | null;
  /** the title the program gave the conversation */
  title(): string | null;
  kill(sync?: boolean): void;
}
