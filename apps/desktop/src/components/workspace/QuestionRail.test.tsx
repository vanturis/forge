import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type * as RpcModuleNs from "@/lib/rpc";
import { useUi } from "@/stores/ui";
import type { ChatItem } from "./chat-items";

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<typeof RpcModuleNs>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { previewText, QuestionRail, questionsOf, questionStepper } = await import("./QuestionRail");

const user = (seq: number, text: string, auto = false): ChatItem => ({ kind: "user", key: `u${seq}`, seq, text, ts: "", uuid: null, attachments: [], remote: false, auto, edited: false, task: null, agents: null, providers: null });
const answer = (seq: number, text: string): ChatItem => ({ kind: "assistant", key: `a${seq}`, seq, text, streaming: false, ts: "" });
const chat = [user(10, "Baue den Warenkorb"), answer(11, "Ich schaue."), answer(12, "**Fertig** mit `cart.ts`"), user(13, "weiter", true), user(14, "Jetzt Tests"), user(20, "Und die Doku")];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
beforeEach(() => {
  callMock.mockReset();
  useUi.setState({ focusEvent: null });
});
afterEach(cleanup);

function setup(over: Partial<Parameters<typeof QuestionRail>[0]> = {}) {
  const scrollRef = { current: document.createElement("div") };
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <QuestionRail sessionId="s1" items={chat} hasOlder={false} oldestSeq={10} scrollRef={scrollRef} visible={() => ({ from: 14, to: 14 })} onEnd={() => {}} {...over} />
    </QueryClientProvider>,
  );
}
const seqs = () => [...document.querySelectorAll("[data-question]")].map((e) => Number(e.getAttribute("data-question")));

describe("question rail", () => {
  it("lists the user's questions with the end of each answer", () => {
    expect(questionsOf(chat)).toEqual([
      { seq: 10, text: "Baue den Warenkorb", answer: "**Fertig** mit `cart.ts`" },
      { seq: 14, text: "Jetzt Tests", answer: null },
      { seq: 20, text: "Und die Doku", answer: null },
    ]);
    expect(previewText("**Fertig** mit `cart.ts`.\n- [Plan](x.md) für fz_gelaende")).toBe("Fertig mit cart.ts. - Plan für fz_gelaende");
  });

  it("shows a question while pointing at its mark and goes there on a click", () => {
    setup();
    const rail = screen.getByRole("slider");
    expect(seqs()).toEqual([10, 14, 20]);
    expect(screen.queryByText("Fertig mit cart.ts")).toBeNull();
    fireEvent.pointerMove(rail, { clientY: 3 });
    expect(screen.getByText("Baue den Warenkorb")).toBeTruthy();
    expect(screen.getByText("Fertig mit cart.ts")).toBeTruthy();
    fireEvent.click(rail);
    expect(useUi.getState().focusEvent).toEqual({ sessionId: "s1", seq: 10 });
    fireEvent.pointerLeave(rail);
    expect(screen.queryByText("Baue den Warenkorb")).toBeNull();
  });

  it("works with the keyboard", () => {
    setup();
    const rail = screen.getByRole("slider");
    fireEvent.keyDown(rail, { key: "End" });
    fireEvent.keyDown(rail, { key: "ArrowUp" });
    expect(rail.getAttribute("aria-valuetext")).toBe("Jetzt Tests");
    fireEvent.keyDown(rail, { key: "Enter" });
    expect(useUi.getState().focusEvent?.seq).toBe(14);
  });

  it("steps to the question before and after the one on screen, as long as it is shown", () => {
    const { unmount } = setup();
    questionStepper("s1")!(1);
    expect(useUi.getState().focusEvent?.seq).toBe(20);
    questionStepper("s1")!(-1);
    expect(useUi.getState().focusEvent?.seq).toBe(14);
    questionStepper("s1")!(-1);
    expect(useUi.getState().focusEvent?.seq).toBe(10);
    unmount();
    expect(questionStepper("s1")).toBeNull();
  });

  it("goes from question to question with the wheel and to the end after the last one", () => {
    const onEnd = vi.fn();
    setup({ onEnd });
    const rail = screen.getByRole("slider");
    let time = 1000;
    const turn = (deltaY: number, after = 100) => {
      const e = new WheelEvent("wheel", { deltaY, clientY: 5, bubbles: true });
      Object.defineProperty(e, "timeStamp", { value: (time += after) });
      fireEvent(rail, e);
      return useUi.getState().focusEvent?.seq;
    };
    // It starts at the mark under the pointer, the second question.
    fireEvent.pointerMove(rail, { clientY: 10 });
    expect(turn(100)).toBe(14);
    expect(turn(-100)).toBe(10);
    // A trembling hand does not take it back.
    fireEvent.pointerMove(rail, { clientY: 2 });
    expect(turn(-100)).toBe(10);
    expect(turn(100)).toBe(14);
    expect(turn(100)).toBe(20);
    expect(onEnd).not.toHaveBeenCalled();
    turn(100);
    expect(onEnd).toHaveBeenCalledTimes(1);
    // A trackpad sends small amounts: together they make one step.
    expect(turn(-20, 10)).toBe(20);
    expect(turn(-20, 10)).toBe(20);
    expect(turn(-20, 100)).toBe(14);
  });

  it("adds the questions older than the loaded history", async () => {
    callMock.mockResolvedValue([{ seq: 2, text: "Ganz am Anfang", answer: "Ja." }, { seq: 10, text: "Baue den Warenkorb", answer: null }]);
    setup({ hasOlder: true });
    await vi.waitFor(() => expect(seqs()).toEqual([2, 10, 14, 20]));
    expect(callMock).toHaveBeenCalledWith("sessions.questions", { sessionId: "s1" });
  });

  it("stays away with a single question", () => {
    setup({ items: chat.slice(0, 3) });
    expect(screen.queryByRole("slider")).toBeNull();
  });
});
