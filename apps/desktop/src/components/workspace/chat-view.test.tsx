import type * as Rpc from "@/lib/rpc";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import type { ChatItem } from "./chat-items";

const callMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rpc", async (original) => ({ ...(await original<typeof Rpc>()), rpc: { call: callMock } }));

const { ChatViewToggle, chatView, chooseChatView, filterChatItems, setChatView } = await import("./chat-view");
const { keys, queryClient } = await import("@/lib/queries");

afterEach(cleanup);

const user = (key: string, text: string): ChatItem => ({ kind: "user", key, seq: 1, text, ts: "", uuid: null, attachments: [], remote: false, auto: false, edited: false, task: null, agents: null, providers: null });
const answer = (key: string, text: string): ChatItem => ({ kind: "assistant", key, seq: 2, text, streaming: false, ts: "" });
const tool = (key: string): ChatItem =>
  ({ kind: "tool", key, ts: "", use: { type: "tool.use", toolUseId: key, name: "Bash", input: {}, parentToolUseId: null }, result: null, approval: null, blocked: null, todos: null, superseded: false }) as ChatItem;
const result = (key: string): ChatItem => ({ kind: "result", key, ts: "", body: { type: "turn.result" } }) as unknown as ChatItem;

const chat = [user("u1", "Baue den Warenkorb"), answer("a1", "Ich schaue mir das an."), tool("t1"), answer("a2", "Fertig."), result("r1"), user("u2", "Jetzt Tests"), tool("t2"), answer("a3", " "), answer("a4", "Tests laufen.")];

describe("chat views", () => {
  it("keeps everything in the whole view", () => {
    const f = filterChatItems(chat, "all");
    expect(f.items).toBe(chat);
    expect(f.turnStarts.size).toBe(0);
  });

  it("shows only the user's prompts", () => {
    expect(filterChatItems(chat, "prompts").items.map((i) => i.key)).toEqual(["u1", "u2"]);
  });

  it("shows only Claude's texts and marks the first answer of each turn", () => {
    const f = filterChatItems(chat, "answers");
    expect(f.items.map((i) => i.key)).toEqual(["a1", "a2", "a4"]);
    expect([...f.turnStarts]).toEqual(["a1", "a4"]);
  });

  it("remembers the view per session and switches it from the header", () => {
    expect(chatView("s-view")).toBe("all");
    render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ChatViewToggle sessionId="s-view" compact={false} />
        </TooltipProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Prompts" }));
    expect(chatView("s-view")).toBe("prompts");
    expect(screen.getByRole("radio", { name: "Prompts" }).getAttribute("aria-checked")).toBe("true");
    setChatView("s-view", "answers");
    expect(chatView("s-other")).toBe("all");
  });

  it("saves focus as the mode of every session", async () => {
    queryClient.setQueryData(keys.settings, { focusChat: false } as never);
    callMock.mockResolvedValue({ focusChat: true });
    setChatView("s-one", "answers");
    chooseChatView("s-one", "focus");
    expect(chatView("s-one")).toBe("focus");
    expect(chatView("s-two")).toBe("focus");
    // A search hit may show the whole chat of one session without leaving the mode.
    setChatView("s-two", "all");
    expect([chatView("s-one"), chatView("s-two")]).toEqual(["focus", "all"]);
    queryClient.removeQueries({ queryKey: keys.settings });
  });
});
