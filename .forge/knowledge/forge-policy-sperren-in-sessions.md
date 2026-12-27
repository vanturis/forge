---
title: "Sperrliste (FORGE-Policy): sechs Regeln, Standard, Knopf auf der Karte (PolicySwitch, setPolicyRule)"
summary: "Welche Befehle FORGE immer blockiert, warum es nur noch sechs Regeln sind, wie man sie im Chat umschaltet und was beim Hinzufügen oder Entfernen einer Regel zu beachten ist."
tags: ["policy","git","chat","konvention","stolperfalle"]
updated: "2026-12-27T12:45:00.770Z"
---

## Nur wirklich Zerstörerisches (Entscheidung des Besitzers, 2026-12-27)
Sechs Regeln, alle standardmäßig an: `git-force-push` (auch `--mirror` und `--prune`), `git-reset-hard`, `git-clean-force`, `rm-root`, `format-disk`, `sensitive-path`.

- Gestrichen wurden unter anderem „Schreiben außerhalb des Projekts“ (87 von 129 Sperren, fast immer harmlos), Push auf geschützte Branches und Branch löschen. Nicht wieder aufnehmen, ohne zu fragen: Eine Sperre, die oft grundlos auslöst, wird abgeschaltet und schützt dann gar nicht.
- `sensitive-path` (Schlüssel, Tokens, Browserprofile) ist nicht „zerstörerisch“, blieb aber: Neue Projekte starten in Autonomous, da sind diese Regeln der einzige Schutz.

## Verhalten
Die Regeln greifen per PreToolUse-Hook, auch in Autonomous, und werden bei jedem Aufruf frisch gelesen. Liste für Nutzer: `docs/SECURITY.md` und die Docs der Website, beide mitziehen.

## Knopf im Chat (Wunsch des Besitzers, 2026-12-27)
Unter einer blockierten Aktion steht „Regel ausschalten“ (`PolicySwitch`), danach „Regel wieder einschalten“, auch per Rechtsklick. Nur für Regeln der Sperrliste: Was Auto Mode, das Profil, `guard-error` oder der Hinweis `dev-server` ablehnt, hat keinen Schalter. Die Liste wird immer ganz gespeichert, deshalb nur über `setPolicyRule`, das vom gespeicherten Stand ausgeht. Die KI versucht es nicht von selbst noch einmal.

## Stolperfallen beim Ändern
- **Regel entfernen:** In gespeicherten Einstellungen und auf anderen PCs steht ihre Id noch in `disabledPolicyRules`. `knownPolicyRules` filtert beim Lesen, sonst scheitert die Prüfung der ganzen Einstellungen.
- **Regel standardmäßig ausschalten:** braucht eine Migration, die sie einmalig in die gespeicherte Liste schreibt, sonst behalten bestehende Installationen ihre alte.
- Die Sperre liest den ganzen Shell-Befehl. Ein Heredoc, der nur Text mit einem gesperrten Befehl enthält, wird mit gesperrt: solche Dateien mit dem Write-Werkzeug schreiben.
