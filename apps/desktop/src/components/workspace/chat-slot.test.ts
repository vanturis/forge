import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { AgentId } from "@forge/protocol";
import { useUi } from "@/stores/ui";
import { useChatUsage } from "./chat-slot";

const owner = () => useUi.getState().usageCard;

afterEach(() => {
  cleanup();
  useUi.setState({ usageCard: "claude", usagePane: null });
});

describe("sidebar usage", () => {
  it("keeps a manual choice until another session opens, even with the same provider", () => {
    const { rerender } = renderHook(({ id, agent }: { id: string; agent: AgentId | null }) => useChatUsage(null, id, agent), {
      initialProps: { id: "first", agent: "codex" },
    });
    expect(owner()).toBe("codex");
    act(() => useUi.getState().showUsageOf("antigravity"));
    rerender({ id: "first", agent: "codex" });
    expect(owner()).toBe("antigravity");
    rerender({ id: "second", agent: null });
    expect(owner()).toBe("antigravity");
    rerender({ id: "second", agent: "codex" });
    expect(owner()).toBe("codex");
    rerender({ id: "new", agent: "claude" });
    expect(owner()).toBe("claude");
    rerender({ id: "new", agent: "antigravity" });
    expect(owner()).toBe("antigravity");
  });

  it("follows focus between panes without undoing a manual choice on return to the same input", () => {
    const main = renderHook(() => useChatUsage(null, "first", "codex"));
    const pane = renderHook(() => useChatUsage("right", "second", "antigravity"));
    expect(owner()).toBe("codex");
    act(() => pane.result.current());
    expect(owner()).toBe("antigravity");
    act(() => useUi.getState().showUsageOf("claude"));
    act(() => pane.result.current());
    expect(owner()).toBe("claude");
    act(() => main.result.current());
    expect(owner()).toBe("codex");
    act(() => pane.result.current());
    pane.unmount();
    expect(owner()).toBe("codex");
  });
});
