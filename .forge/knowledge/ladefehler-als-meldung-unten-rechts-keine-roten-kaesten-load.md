---
title: "Ladefehler als Meldung unten rechts, keine roten Kästen (LoadError, toast.loadFailed, ErrorBanner)"
summary: "Vorgabe des Besitzers vom 2026-12-24: Was nicht geladen werden konnte, meldet sich unten rechts. Vor jeder neuen Abfrage mit Fehleranzeige lesen."
tags: ["ui","konvention","stolperfalle"]
updated: "2026-12-23T23:21:33.514Z"
---

# Ladefehler (Vorgabe des Besitzers, 2026-12-24)
- Fehler beim Laden nie als roten Kasten in die Seite setzen. `<LoadError query={q} title={…} />` aus `components/ui/load-error.tsx` zeigt eine Meldung unten rechts mit „Erneut laden“.
- Sind ältere Daten da, bleibt die Seite unverändert. Fehlt der Inhalt, steht dort nur die graue Zeile „Nicht geladen, Erneut laden“. Steht `LoadError` in einem `isError ? … : Inhalt`, braucht es `instead`, sonst bliebe die Fläche bei vorhandenen alten Daten leer.
- Derselbe Text kommt höchstens einmal pro Minute (`toast.loadFailed`), sonst meldet sich jede regelmäßige Abfrage neu. Nach „Erneut laden“ gilt ein weiterer Fehler wieder als neu.

# Wo `ErrorBanner` bleibt
Zustände, die zum Gezeigten gehören: Merge-Konflikt, gescheiterte Anmeldung oder Installation, Claude Code fehlt, Projektordner fehlt, Fehler einer im Dialog gestarteten Aktion. Dauerhafte Gründe in der Dateivorschau („zu groß“) stehen als grauer Text, ohne Meldung: erneut laden hilft dort nicht.
