/** Event types the replay is made of. */
export const HISTORY_TYPES = ["user.message", "message.edited", "assistant.text", "tool.use", "files.rewound", "agent.switched"] as const;

/** tools that start a subagent */
export const AGENT_TOOLS: ReadonlySet<string> = new Set(["Agent", "Task"]);
