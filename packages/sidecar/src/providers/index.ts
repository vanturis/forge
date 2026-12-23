import type { ProviderId } from "@forge/protocol";
import { antigravity } from "./antigravity.js";
import { codex } from "./codex.js";
import type { ProviderAdapter } from "./types.js";

export const ADAPTERS: Record<ProviderId, ProviderAdapter> = { antigravity, codex };
