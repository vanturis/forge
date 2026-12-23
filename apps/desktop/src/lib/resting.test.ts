import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startResting } from "./resting";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("./rpc", () => ({ isTauri: () => true }));

let focused = true;
let visibility: DocumentVisibilityState = "visible";
let stop = () => {};
const release = vi.fn();
const blur = () => {
  focused = false;
  window.dispatchEvent(new Event("blur"));
};
const focus = () => {
  focused = true;
  window.dispatchEvent(new Event("focus"));
};
const show = (v: DocumentVisibilityState) => {
  visibility = v;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  focused = true;
  visibility = "visible";
  vi.spyOn(document, "hasFocus").mockImplementation(() => focused);
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  stop = startResting(release);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("resting window", () => {
  it("rests after a while in the background, not for a quick look elsewhere, and wakes with the focus", () => {
    blur();
    vi.advanceTimersByTime(30_000);
    focus();
    vi.advanceTimersByTime(120_000);
    expect(invoke).not.toHaveBeenCalled();

    blur();
    vi.advanceTimersByTime(60_000);
    expect(invoke).toHaveBeenLastCalledWith("set_window_resting", { resting: true });
    expect(release).toHaveBeenCalledTimes(1);
    focus();
    expect(invoke).toHaveBeenLastCalledWith("set_window_resting", { resting: false });
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("rests at once when minimized", () => {
    blur();
    show("hidden");
    expect(invoke).toHaveBeenLastCalledWith("set_window_resting", { resting: true });
    show("visible");
    expect(invoke).toHaveBeenLastCalledWith("set_window_resting", { resting: false });
  });

  it("counts reading on a second screen as use", () => {
    blur();
    vi.advanceTimersByTime(50_000);
    window.dispatchEvent(new Event("wheel"));
    vi.advanceTimersByTime(50_000);
    expect(invoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(release).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("pointermove"));
    expect(invoke).toHaveBeenLastCalledWith("set_window_resting", { resting: false });
  });
});
