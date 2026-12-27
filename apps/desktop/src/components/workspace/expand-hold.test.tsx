import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useExpandHold } from "./expand-hold";
import { FollowState } from "./follow";

function Area({ follow, height, onEnd }: { follow: FollowState; height: number; onEnd: (atEnd: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const hold = useExpandHold(ref, follow, { onEnd });
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (el) Object.defineProperties(el, { scrollHeight: { value: height, configurable: true }, clientHeight: { value: 500, configurable: true } });
      }}
      onClickCapture={hold.onClickCapture}
    >
      <div data-chat-row>
        <button aria-expanded={false}>Karte</button>
        <button aria-expanded={false} aria-haspopup="menu">
          Menü
        </button>
      </div>
    </div>
  );
}

describe("useExpandHold", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("stops following while a card opens, and follows again only if the end is still in view", () => {
    for (const [height, atEnd] of [
      [510, true],
      [900, false],
    ] as const) {
      const follow = new FollowState();
      const onEnd = vi.fn();
      render(<Area follow={follow} height={height} onEnd={onEnd} />);
      fireEvent.click(screen.getByText("Karte"));
      expect(follow.pinned).toBe(false);
      vi.advanceTimersByTime(500);
      expect(onEnd).toHaveBeenCalledExactlyOnceWith(atEnd);
      expect(follow.pinned).toBe(atEnd);
      cleanup();
    }
  });

  it("leaves menus alone", () => {
    const follow = new FollowState();
    render(<Area follow={follow} height={900} onEnd={() => {}} />);
    fireEvent.click(screen.getByText("Menü"));
    expect(follow.pinned).toBe(true);
  });
});
