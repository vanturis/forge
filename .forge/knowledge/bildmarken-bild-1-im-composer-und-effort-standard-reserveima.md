---
title: "Bildmarken [Bild #1] im Composer und Effort Standard (reserveImage, renumberImages, start undefined/null)"
summary: "Wie die Marken der Bilder im Text ihre Nummern behalten (Upload, Entfernen, Senden) und warum null bei Modell und Effort eine Wahl ist; vor Änderungen an Anhängen, Entwürfen oder useComposerOptions lesen."
tags: ["composer","chat","sidecar","stolperfalle","konvention"]
updated: "2026-12-26T10:25:15.636Z"
---

# Bildmarken im Composer
- Beim Einfügen, Hineinziehen oder Auswählen steht `[Bild #n]` (englisch `[Image #n]`) am Cursor. Beide Schreibweisen gelten immer (`packages/protocol/src/image-marks.ts`).
- Die Nummer ist der Platz des Bildes in `Draft.images` (`stores/drafts.ts`). **Dateien nur über `updateFiles` ändern**: Dort rücken die Marken im Text nach, und die Bilder bleiben in der Reihenfolge ihrer Nummern, auch wenn Uploads durcheinander fertig werden. Die KI ordnet die Marken nach der Reihenfolge der Bilder zu.
- `reserveImage` vergibt die Nummer vor dem Upload, damit die Marke dort steht, wo eingefügt wurde. `releaseImage` nimmt sie nach einem Fehlschlag zurück.
- Wandert ein Entwurf in eine neue Session, zuerst die gesendeten Bilder aus dem alten Entwurf nehmen, dann Text und Dateien übertragen, sonst zählen die Marken falsch.
- Marke löschen lässt das Bild angehängt; Bild entfernen nimmt die Marke mit. Titel und Verlauf der Eingabe lassen Marken weg (`withoutImageMarks`).
- Zu große Bilder gehen als Pfad an die KI, dann mit `(#n)` am Namen (`claude/attachments.ts`).

# Effort und Modell: null ist eine Wahl
- `undefined` heißt „nicht gewählt“ (Standard des Projekts), `null` heißt „Standard des Programms“. Das gilt im Entwurf, in `options.start` und in `sessions.start`. Vorher machte `??` aus „Standard“ sofort wieder den Projektwert, der Regler sprang auf High.
- In laufenden Sessions zeigt `useComposerOptions` eine Änderung über `pending`, bis die Antwort da ist. Ereignisse und Antworten zu einer früheren Änderung dürfen den Regler nicht zurücksetzen.
