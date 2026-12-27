---
title: "Projektwissen hält sich selbst aktuell (KnowledgeCare, DriftChecker, reviewKnowledge, knowledgeCare)"
summary: "Wie FORGE Einträge nach Codeänderungen inhaltlich gegen den Code prüft und berichtigt, was das kostet und welche Grenzen gelten; vor Änderungen an der Wissensprüfung lesen."
tags: ["kontext","sidecar","tokens","konvention","stolperfalle","wissen"]
updated: "2026-12-27T12:46:36.489Z"
---

Vorgabe des Besitzers (2026-12-26): Nicht nur Verweise prüfen, das Wissen muss inhaltlich stimmen. Ein falscher Eintrag ist schlimmer als keiner.

## Ablauf (`knowledge/care.ts`, Einstellung `knowledgeCare`)
Nach einem Durchlauf, höchstens alle 20 Minuten je Projekt, nicht in Worktrees, nicht bei ausgeschaltetem Projektwissen und nicht, solange eine Session des Projekts arbeitet:
1. **Tote Verweise** (`RefChecker`), bis zu fünf Einträge.
2. **Inhalt** (`knowledge/drift.ts`): `moved` findet ohne Tokens Einträge, deren genannte Dateien seit ihrem Stand Commits haben. `evidence` behält nur Änderungen, die einen Namen aus dem Eintrag berühren. Berührt nichts den Eintrag, gilt er ohne KI als richtig.
3. Den Rest vergleicht `reviewKnowledge` mit Diff und heutigem Code: 3 je Durchgang, 24 am Tag je Projekt, je rund 5.000 Tokens.

## Regeln
- Verglichen wird mit HEAD, nicht mit offenen Änderungen: Halbfertiges ist kein Maßstab. Ohne Git entfällt Schritt 2.
- Der Prompt lässt nur ändern, was der gezeigte Code **eindeutig widerlegt**. Begründungen und Entscheidungen des Besitzers stehen nicht im Code und bleiben. Beim Ändern des Prompts mit einem absichtlich falschen und einem richtigen Eintrag gegenprüfen.
- Nur der Code im Prompt wird geschwärzt, nie der Eintrag: Er kommt als Text zurück und hätte sonst Lücken.
- Kommt ein Text auf unter 60 % der Länge zurück, bleibt der alte. Schlägt die KI fehl (Limit, nicht angemeldet), ist zwei Stunden Ruhe.
- Bis zu welchem Commit ein Eintrag geprüft ist, steht je Rechner in `<dataDir>/knowledge-checked.json`. Ein neueres `updated` macht den Vermerk ungültig.
- Sessions müssen seit 2026-12-27 nicht mehr bei jeder Änderung Einträge nachziehen, nur Falsches berichtigen, das ihnen auffällt.
