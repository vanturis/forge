---
title: "Eigenständiger Hintergrunddienst, Update ohne Session-Verlust (standalone.ts, sidecar.json, keepSessions)"
summary: "Wie der Sidecar unabhängig vom Fenster weiterläuft, wie Updates bei laufenden Agenten ablaufen und wie Sessions einen Neustart des Dienstes überstehen; vor Änderungen an Start, Beenden oder Update lesen."
tags: ["update","sessions","sidecar","tauri","windows","stolperfalle"]
updated: "2026-12-26T16:20:08.000Z"
---

Wunsch des Besitzers (2026-12-26): Stirbt oder hängt das Fenster, laufen Agenten weiter, und Updates gehen auch bei laufenden Agenten. Abgelehnt: Speicherlimit für Prozesse der Sessions, Wächter für hängende Fenster. Kein Umstieg auf GPUI. Begründung: ADR 0013, Nachträge.

## Dienst und Fenster
- Verbindung über TCP auf 127.0.0.1 statt stdio (`src-tauri/src/sidecar.rs`, `packages/sidecar/src/rpc/standalone.ts`). Port, PID und Schlüssel stehen in `run/sidecar.json` im Datenordner (Debug-Build: `run-dev/`), Ausgaben in `run/sidecar.log`. Erste Zeile des Fensters ist der Schlüssel.
- Fenster normal geschlossen: `{"forge":"quit"}`, der Dienst endet. Fenster weg ohne quit: alles läuft weiter, ohne Fenster und Arbeit Ende nach 10 min (`FORGE_LINGER`, Debug-Build 0).
- Ohne `FORGE_RUN_FILE` läuft der Sidecar weiter über stdio (Tests, e2e).
- Windows: Start über den Helfer `forge-desktop.exe --start-sidecar`, der sofort endet. Sonst reißt `taskkill /T` oder der Task-Manager den Dienst mit. Das Job-Objekt gehört dem Dienst selbst (`job.rs`, `hand_over`): Stürzt er ab, sterben seine Kinder.
- Stolperfalle: vom Helfer nie mit `.output()` lesen, der Dienst erbt die Pipe und es hängt ewig.

## Update
- `scripts/protocol-hash.mjs` bildet einen Fingerabdruck über `packages/protocol/src`; er steckt in UI, Sidecar und `update.json`.
- Kleines Windows-Update mit gleichem Fingerabdruck: nur das Fenster startet neu (`install_update` mit `keepSessions`), der alte Dienst wird getauscht, sobald alles ruht (`replaceOldSidecar`).
- Sonst wartet das Update, bis nichts mehr arbeitet (`whenIdle` in `lib/app-install.ts`), mit „Jetzt neu starten“ und Abbrechen. Ein Telefonanruf zählt als Arbeit.
- Dev-Server enden beim Tausch des Dienstes, Terminals beim Neustart des Fensters.

## Sessions über den Neustart des Dienstes
- Freigaben, Sperrliste und FORGE-Werkzeuge laufen im Sidecar, ein neuer kann laufende CLI-Prozesse nicht übernehmen: anhalten, merken, per `resume` fortsetzen (`sessions/update-resume.ts`, Tabelle `update_resume`).
- Reihenfolge: Download, `app.prepareInstall`, dann `invoke("install_update")`; scheitert es, `prepareInstall { cancel: true }`. `noteShutdown()` muss vor `lifecycle.shutdown()` laufen. Marken verfallen nach 30 min.
- Zweistufiges Update: `AppUpdateService.holdsResume()` hält die Sessions zurück.

## Stolperfallen in Tests
- Zeitstempel der Marken kommen aus der Uhr der `SessionService`, nicht aus `now()` in db.ts.
- `FORGE_APP_VERSION` ist in einer FORGE-Session gesetzt.
- DB-Tests brauchen das mitgelieferte Node (`%LOCALAPPDATA%/forge/runtime/node`), ein älteres scheitert an `enableDefensive`.
- Lokaler Debug-Build der App: `npx vite build`, dann `npx tauri build --debug --no-bundle --config <Datei mit leerem beforeBuildCommand>`; der Befehl in der Konfiguration nutzt `&&`, das PowerShell 5.1 nicht kann.
