import type { remote as De } from "../../de/core/remote.js";

export const remote: typeof De = {
  codexNotConnected: "Codex is not connected to ChatGPT right now.",
  codexEnded: "The Codex process has ended. Turn remote control off and on again.",
  codexMfa: "ChatGPT requires two-factor sign-in for this. Turn it on in ChatGPT under Settings, Security, sign in to Codex again and try once more.",
  codexRefused: (status) => `ChatGPT refused the connection (HTTP ${status}).`,
  noGuard: "Codex did not accept FORGE's blocklist. Without it, remote control stays off.",
  agyEnded: "Antigravity has ended remote control.",
  agyNotAllowed: "Remote control is not available for this Google account.",
  agyNoConnection: "Antigravity did not report a connection. Check your internet connection and try again.",
};
