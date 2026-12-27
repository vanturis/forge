import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { keys } from "@/lib/queries";
import type * as RpcModuleNs from "@/lib/rpc";
import type * as SlowModuleNs from "@/lib/slow-computer";
import { useToasts } from "@/stores/toast";

const callMock = vi.fn();
const hardware = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<typeof RpcModuleNs>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));
vi.mock("@/lib/slow-computer", async (orig) => ({ ...(await orig<typeof SlowModuleNs>()), readHardware: () => hardware() }));

const { LowPowerOffer } = await import("./LowPowerOffer");
const { isSlow } = await import("@/lib/slow-computer");

const settings = { setupDone: true, syncAsked: true, usageStatsAsked: true, designAsked: true, lowPower: false };
const start = async (over: Partial<typeof settings> = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(keys.settings, { ...settings, ...over });
  render(
    <QueryClientProvider client={client}>
      <LowPowerOffer />
    </QueryClientProvider>,
  );
  await act(() => vi.advanceTimersByTimeAsync(10_000));
};
const offers = () => useToasts.getState().toasts.filter((x) => x.action);

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  useToasts.setState({ toasts: [] });
  callMock.mockReset().mockImplementation(async (_method: string, patch: object) => ({ ...settings, ...patch }));
  hardware.mockReturnValue({ cores: 4, memory: 8 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("isSlow", () => {
  it("goes by cores, memory and a missing graphics card; what is unknown does not count", () => {
    expect(isSlow({ cores: 4 })).toBe(true);
    expect(isSlow({ cores: 8, memory: 4 })).toBe(true);
    expect(isSlow({ cores: 16, memory: 8, graphics: "ANGLE (Microsoft, Microsoft Basic Render Driver)" })).toBe(true);
    expect(isSlow({ cores: 8, memory: 8, graphics: "ANGLE (NVIDIA GeForce RTX 4080)" })).toBe(false);
    expect(isSlow({})).toBe(false);
  });
});

describe("LowPowerOffer", () => {
  it("offers the mode once on a slow computer and turns it on", async () => {
    await start();
    expect(offers()).toHaveLength(1);
    await act(async () => offers()[0]!.action!.onClick());
    expect(callMock).toHaveBeenCalledWith("settings.update", { lowPower: true });
    cleanup();
    useToasts.setState({ toasts: [] });
    await start();
    expect(offers()).toHaveLength(0);
  });

  it("stays quiet on a fast computer, while a first question is open, and when the mode is on", async () => {
    hardware.mockReturnValue({ cores: 16, memory: 8 });
    await start();
    cleanup();
    localStorage.clear();
    hardware.mockReturnValue({ cores: 2 });
    await start({ designAsked: false });
    cleanup();
    await start({ lowPower: true });
    expect(offers()).toHaveLength(0);
  });
});
