---
title: "Sperrliste (FORGE-Policy): Regeln, Standard, Knopf auf der Karte (PolicySwitch, setPolicyRule)"
summary: "Welche FORGE-Policy-Regeln Sessions blockieren, welche standardmäßig aus sind, wie man sie im Chat umschaltet und wie Standardänderungen bei Updates migriert werden."
tags: ["policy","git","chat","stolperfalle"]
updated: "2026-12-27T09:41:22.196Z"
---

Regeln: `PolicyRuleId` in `packages/protocol/src/models.ts`, Prüfung in `packages/sidecar/src/policy/guard.ts`, Schalter unter Einstellungen (`PolicySettings.tsx`). Sie greifen per PreToolUse-Hook, auch im Autonomous-Profil, und werden bei jedem Aufruf frisch gelesen. Die vollständige Liste steht in `docs/SECURITY.md`.

Standardmäßig aus (`DEFAULT_DISABLED_POLICY_RULES`): `git-push-protected` und `git-branch-delete`. Branch-Löschen ist aus, damit Claude die Branches fertiger Agenten löschen kann. **Der Besitzer hat bei sich mehr Regeln aus, will den Standard aber so lassen, wie er am sinnvollsten ist (2026-12-27).** Neue Projekte starten in Autonomous, da sind die Regeln der einzige Schutz.

## Knopf im Chat (Wunsch des Besitzers, 2026-12-27)
Unter einer blockierten Aktion steht „Regel ausschalten“ (`PolicySwitch` in `components/workspace/PolicyBlock.tsx`), danach „Regel wieder einschalten“, beides auch per Rechtsklick. Nur für Regeln der Sperrliste: Was Auto Mode, das Profil (`permission-mode`), `guard-error` oder der Hinweis `dev-server` ablehnt, hat keinen Schalter. Die Liste wird immer ganz gespeichert, deshalb nur über `setPolicyRule` (`lib/policy-rules.ts`), das wartet und vom gespeicherten Stand ausgeht. Die KI versucht es nicht von selbst noch einmal.

## Einen Standard ändern
Regel in `DEFAULT_DISABLED_POLICY_RULES` aufnehmen und zusätzlich eine Migration in `MIGRATIONS` (`packages/sidecar/src/persistence/db.ts`) anhängen, die die Regel per `json_insert` einmalig in die gespeicherte Liste `disabledPolicyRules` schreibt. Ohne Migration behalten bestehende Installationen ihre alte Liste. Wer die Regel danach wieder einschaltet, behält das. Test-Muster: `packages/sidecar/test/db-settings.test.ts`. `docs/SECURITY.md` mitziehen.
