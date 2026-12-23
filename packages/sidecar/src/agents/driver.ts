import type { PermissionMode } from "@forge/protocol";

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
  /** the program's own conversation to go on with */
  resume: string | null;
}

export interface DriverPrompt {
  text: string;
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
  textEnd(id: string, text: string): void;
  thinking(id: string): void;
  tool(toolUseId: string, name: string, input: Record<string, unknown>): void;
  toolEnd(toolUseId: string, text: string, isError: boolean): void;
  /** an image the program made, as a file */
  image(toolUseId: string, file: string, prompt: string): void;
  todos(items: Array<{ content: string; status: "pending" | "in_progress" | "completed" }>): void;
  context(used: number, size: number): void;
  compacted(): void;
  retry(error: string): void;
  /** false: refused, by the policy, the mode or the user */
  approve(req: ToolRequest): Promise<boolean>;
  /** the user's answers by question id; null when declined */
  ask(questions: DriverQuestion[]): Promise<Record<string, string> | null>;
  exit(error: Error | null): void;
}

/** One conversation with another provider's program. FORGE asks for one turn at a time. */
export interface AgentDriver {
  /** connects and opens the conversation */
  open(): Promise<{ conversationId: string; model: string | null }>;
  prompt(p: DriverPrompt): Promise<TurnEnd>;
  /** adds to the running turn; false when the program cannot, the message then waits for the next turn */
  steer(p: DriverPrompt): Promise<boolean>;
  interrupt(): Promise<void>;
  setModel(model: string): Promise<void>;
  setEffort(effort: string | null): Promise<void>;
  setMode(mode: PermissionMode): Promise<void>;
  /** the title the program gave the conversation */
  title(): string | null;
  kill(sync?: boolean): void;
}
