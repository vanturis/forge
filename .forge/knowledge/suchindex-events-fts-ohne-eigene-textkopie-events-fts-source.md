---
title: "Suchindex events_fts ohne eigene Textkopie (events_fts_source, dropOldSearchCopy, compactIfWorthIt, VACUUM)"
summary: "Wie der FTS5-Suchindex über Chats und Tool-Ausgaben seit 2026-12-15 seinen Text aus events liest, warum die Umstellung ohne Neuaufbau lief, und welche Fallen es bei Triggern, defensive mode und VACUUM gibt; nötig vor jeder Änderung an events_fts, den Triggern oder dem indizierten Text."
tags: ["sidecar","suche","stolperfalle","performance"]
updated: "2026-12-15T10:18:26.729Z"
---

# Suchindex events_fts ohne eigene Textkopie

Stand 2026-12-15. `events_fts` (FTS5, `packages/sidecar/src/persistence/db.ts`) ist ein **External-Content-Index**: `content = 'events_fts_source'`, eine View, die pro Event genau den Text liefert, den die Trigger indizieren (user.message/assistant.text: `$.text`, tool.use: Name + alle Text-Werte des Inputs per `json_tree`, tool.result: `$.content.text`).

Vorher hatte der Index eine eigene Kopie des Textes (`events_fts_content`), bei 577 MB Datenbank 180 MB. Anlass: ein Nutzer hat eine `forge.db` von 500 GB. Auf der Datenbank des Besitzers: 551 MB auf 314 MB.

## Umstellung ohne Neuaufbau
Ein `rebuild` hätte bei hunderten GB Stunden gedauert. Die Migration ändert nur die Definition in `sqlite_schema` (`PRAGMA writable_schema = ON`, `UPDATE sqlite_schema`, `PRAGMA writable_schema = RESET`). Das geht, weil Rowids und Text identisch bleiben und FTS5 den Index (`_data`, `_idx`, `_docsize`) bei normalem und externem Inhalt gleich speichert. `RESET` lädt das Schema in derselben Verbindung neu, ein Neuöffnen ist nicht nötig.
- **node:sqlite hat defensive mode standardmäßig an** (Node 24): `writable_schema` bleibt dann stumm auf 0, Schattentabellen sind schreibgeschützt. `migrate()` schaltet ihn mit `enableDefensive(false)` nur während der Migrationen aus, `dropOldSearchCopy` nur pro Schritt.
- Die alte Kopie löscht `dropOldSearchCopy()` in Schritten zu 1.000 Zeilen (App: erster Schritt 30 s nach dem Start, dann alle 50 ms, `SEARCH_COPY_*` in `app.ts`), am Ende `DROP TABLE`. Ein einzelnes `DROP TABLE` würde jede Seite der Tabelle lesen und den Sidecar minutenlang blockieren.

## Stolperfallen
- **Löschen braucht den alten Text:** Der Trigger `events_fts_delete` ruft `INSERT INTO events_fts(events_fts, rowid, text) VALUES ('delete', old.rowid, <gleicher Ausdruck mit old.body>)`. Ein `DELETE FROM events_fts WHERE rowid = …` im AFTER-DELETE-Trigger findet die Zeile in der View nicht mehr und lässt die Tokens im Index stehen.
- **`integrity-check` findet solche verwaisten Einträge nicht.** Tests zählen deshalb direkt im Index (`SELECT count(*) FROM events_fts WHERE events_fts MATCH ?`), ohne Join auf events (`test/search-index.test.ts`).
- **Wer den indizierten Text ändert** (neuer Event-Typ, anderer Ausdruck), muss View, Insert-Trigger und Delete-Trigger gleich ändern und danach `INSERT INTO events_fts(events_fts) VALUES ('rebuild')` laufen lassen. Bei großen Datenbanken dauert das lange.
- Events werden nie per UPDATE geändert. Käme das dazu, bräuchte es einen Update-Trigger mit 'delete' (alter Text) und Insert (neuer Text).

## Verkleinern der Datei
`compactIfWorthIt()` läuft in `createApp` direkt nach `new Db`: `VACUUM` nur, wenn mindestens 64 MB und 20 % der Datei frei sind und die Datei höchstens 4 GB groß ist (bei 550 MB rund 3 s, einmalig). Größere Dateien werden nicht automatisch verkleinert: VACUUM bräuchte Minuten bis Stunden und noch einmal so viel freien Platz. Dort füllen neue Events den freien Platz, die Datei wächst erst danach weiter.
