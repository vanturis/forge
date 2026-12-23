import { useEffect } from "react";
import type { ResultOf } from "@forge/protocol";
import { keys, queryClient } from "@/lib/queries";
import { useUi } from "@/stores/ui";
import { playUiSound, type UiSoundKind } from "./sounds";

/** A tick for an action in the interface, if the user switched "Töne der Oberfläche" on. */
export function uiSound(kind: UiSoundKind) {
  if (queryClient.getQueryData<ResultOf<"settings.get">>(keys.settings)?.uiSounds === true) playUiSound(kind);
}

/**
 * Sounds for what changes in the layout. They hang on the state, not on the buttons: a shortcut, the
 * palette, a menu or a click all sound the same, and nothing has to remember to call them.
 */
export function useUiSounds() {
  useEffect(
    () =>
      useUi.subscribe((s, prev) => {
        if (s.view !== prev.view || s.workspaceTab !== prev.workspaceTab || s.activeProjectId !== prev.activeProjectId) return uiSound("switch");
        if (s.activeProjectId && s.activeSession[s.activeProjectId] !== prev.activeSession[s.activeProjectId]) return uiSound("switch");
        // From one of the two windows to the other is a switch, not a close and an open.
        const windows = (u: typeof s) => u.settingsOpen || u.extensionsOpen;
        if (windows(s) !== windows(prev)) return uiSound(windows(s) ? "open" : "close");
        if (s.settingsOpen !== prev.settingsOpen || s.settingsSection !== prev.settingsSection || s.extensionsTab !== prev.extensionsTab || s.skillsTab !== prev.skillsTab) return uiSound("switch");
        for (const k of ["bottomPanelOpen", "rightPanelOpen", "paletteOpen"] as const) if (s[k] !== prev[k]) return uiSound(s[k] ? "open" : "close");
        // Folded is the closed state of the sidebar.
        if (s.sidebarCollapsed !== prev.sidebarCollapsed) return uiSound(s.sidebarCollapsed ? "close" : "open");
        if (s.splitPanes.length !== prev.splitPanes.length) return uiSound(s.splitPanes.length > prev.splitPanes.length ? "open" : "close");
      }),
    [],
  );
}
