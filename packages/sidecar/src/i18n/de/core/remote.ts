export const remote = {
  codexNotConnected: "Codex ist gerade nicht mit ChatGPT verbunden.",
  codexEnded: "Der Prozess von Codex wurde beendet. Schalte die Remote-Steuerung aus und wieder ein.",
  codexMfa: "ChatGPT verlangt dafür eine Zwei-Faktor-Anmeldung. Schalte sie in ChatGPT unter Einstellungen, Sicherheit ein, melde Codex danach neu an und versuche es noch einmal.",
  codexRefused: (status: string) => `ChatGPT hat die Verbindung abgelehnt (HTTP ${status}).`,
  noGuard: "Codex hat die Sperrliste von FORGE nicht übernommen. Ohne sie bleibt die Remote-Steuerung aus.",
  agyEnded: "Antigravity hat die Remote-Steuerung beendet.",
  agyNotAllowed: "Für dieses Google-Konto ist die Remote-Steuerung nicht freigegeben.",
  agyNoConnection: "Antigravity hat keine Verbindung gemeldet. Prüfe das Internet und versuche es noch einmal.",
};
