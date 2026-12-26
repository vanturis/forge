---
title: "Projektwissen hält sich selbst aktuell (KnowledgeCare, DriftChecker, reviewKnowledge, knowledgeCare)"
summary: "Wie FORGE Einträge nach Codeänderungen inhaltlich gegen den Code prüft und berichtigt, was das kostet und welche Grenzen gelten; vor Änderungen an der Wissensprüfung lesen."
tags: ["kontext","sidecar","tokens","konvention","stolperfalle"]
updated: "2026-12-26T13:36:50.797Z"
---

Vorgabe des Besitzers (2026-12-26): Nicht nur Verweise prüfen, das Wissen muss inhaltlich stimmen. Es ist dazu da, dass Sessions nicht alles neu im Code suchen und so Tokens sparen. Ein falscher Eintrag ist schlimmer als keiner.

## Ablauf (`knowledge/care.ts`, Einstellung `knowledgeCare`)
Nach einem Durchlauf, höchstens alle 20 Minuten je Projekt, nicht in Worktrees und nicht, solange eine Session des Projekts arbeitet:
1. **Tote Verweise** (`RefChecker`), bis zu fünf Einträge, `fixKnowledge`.
2. **Inhalt** (`knowledge/drift.ts`): `moved` findet ohne Tokens Einträge, deren genannte Dateien seit ihrem Stand Commits haben, die neueste Änderung zuerst. `evidence` behält nur Änderungen, die einen Namen aus dem Eintrag berühren (oder ab 60 geänderten Zeilen in einer genannten Datei). Berührt nichts den Eintrag, gilt er ohne KI als richtig.
3. Den Rest vergleicht `reviewKnowledge` mit Diff und heutigem Code: 3 je Durchgang, 24 am Tag je Projekt, je rund 5.000 Tokens. `findings` nennt, was falsch war, und steht im Chat.

Bis zu welchem Commit ein Eintrag geprüft ist, steht je Rechner in `<dataDir>/knowledge-checked.json`. Ein neueres `updated` macht den Vermerk ungültig.

## Regeln
- Verglichen wird mit HEAD, nicht mit offenen Änderungen: Halbfertiges ist kein Maßstab. Ohne Git entfällt Schritt 2.
- Der Prompt lässt nur ändern, was der gezeigte Code **eindeutig widerlegt**. Begründungen und Entscheidungen des Besitzers stehen nicht im Code und bleiben. Beim Ändern des Prompts mit einem absichtlich falschen und einem richtigen Eintrag gegenprüfen.
- Nur der Code im Prompt wird geschwärzt, nie der Eintrag: Er kommt als Text zurück und hätte sonst Lücken.
- Kommt ein Text auf unter 60 % der Länge zurück, bleibt der alte. Schlägt die KI fehl (Limit, nicht angemeldet), ist zwei Stunden Ruhe.
- Im Chat ein Ereignis `automation` mit `action: "knowledge"`; die KI erfährt es mit der nächsten Nachricht.

## Auf Wunsch alles prüfen
`knowledge_check` nennt neben toten Verweisen auch die Einträge mit geändertem Code. `knowledge_mark_checked` hakt einen Eintrag als verglichen ab. Der Startkontext verlangt von jeder Session, falsche Einträge sofort zu berichtigen und beschriebenes Verhalten im selben Auftrag nachzuziehen.

Stand 2026-12-26 waren im FORGE-Repo 99 von 107 Einträgen berührt. Dieser Rückstand arbeitet sich über einige Tage ab.
