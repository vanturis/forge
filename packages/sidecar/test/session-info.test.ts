import { describe, expect, it } from "vitest";
import { bestByName, nameScore } from "../src/control/session-info.js";

describe("loose session names", () => {
  it("finds the title a misheard name sounds like", () => {
    expect(nameScore("Nebenstelle LEDs", "Nebenstellen-LED bei fehlender Anmeldung")).toBeGreaterThanOrEqual(0.8);
    expect(nameScore("Ultrafink Test", "Ultrathink-Test")).toBeGreaterThanOrEqual(0.8);
    expect(nameScore("Homecloud", "Home Cloud Automationen")).toBe(1);
    expect(nameScore("Warenkorb", "Login mit Passkeys")).toBe(0);
  });

  it("names one session only when it clearly fits best", () => {
    const titles = ["Warenkorb", "Warenkorb Export", "Login"];
    expect(bestByName("Logn", titles, (t) => t).best).toBe("Login");
    expect(bestByName("Warenkob", titles, (t) => t)).toEqual({ best: null, close: ["Warenkorb", "Warenkorb Export"] });
    expect(bestByName("Stripe", titles, (t) => t)).toEqual({ best: null, close: [] });
  });
});
