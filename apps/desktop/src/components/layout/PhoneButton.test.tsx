import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PhoneState } from "@forge/protocol";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { keys } from "@/lib/queries";
import { rpc } from "@/lib/rpc";
import { t } from "@/i18n";
import { PhoneButton } from "./PhoneButton";

const off: PhoneState = { enabled: false, registration: "off", retryAt: null, message: null, call: null, desk: null };

function show(state: PhoneState, hasPassword = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  qc.setQueryData(keys.phoneState, state);
  qc.setQueryData(keys.phoneConfig, { server: "pbx", hasPassword, notifyNumbers: [] });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <PhoneButton />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

let call: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  call = vi.spyOn(rpc, "call").mockResolvedValue({ ...off, enabled: true, registration: "registering" } as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("phone button", () => {
  it("says that nothing runs while the phone is off, and switches it on from the menu", () => {
    show(off);
    fireEvent.keyDown(screen.getByRole("button", { name: t.layout.phone.offShort }), { key: "Enter" });
    expect(screen.getByText(t.layout.phone.offLabel)).toBeTruthy();
    expect(call).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t.layout.phone.enable));
    expect(call).toHaveBeenCalledWith("phone.setEnabled", { enabled: true });
  });

  it("explains a paused line with its reason and connects on request", () => {
    show({ ...off, enabled: true, registration: "paused", message: "Die Anlage antwortet nicht.", retryAt: new Date().toISOString() });
    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
    const header = screen.getByText(/Die Anlage antwortet nicht\. FORGE/);
    expect(header.textContent).not.toContain("..");
    fireEvent.click(screen.getByText(t.layout.phone.connectNow));
    expect(call).toHaveBeenCalledWith("phone.setEnabled", { enabled: true });
  });

  it("offers only the setup while the password is missing", () => {
    show(off, false);
    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
    expect(screen.queryByText(t.layout.phone.enable)).toBeNull();
    expect(screen.getByText(t.layout.phone.setUp)).toBeTruthy();
  });
});
