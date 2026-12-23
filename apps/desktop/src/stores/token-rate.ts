import { create } from "zustand";
import type { AgentId } from "@forge/protocol";

interface TokenRateState {
  /** output tokens per second of all processes of a provider, from the tokens.rate events */
  perSecond: Partial<Record<AgentId, number>>;
  set: (agent: AgentId, perSecond: number) => void;
}

export const useTokenRate = create<TokenRateState>((set) => ({
  perSecond: {},
  set: (agent, perSecond) => set((s) => ({ perSecond: { ...s.perSecond, [agent]: perSecond } })),
}));
