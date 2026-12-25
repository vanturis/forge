import { useEffect } from "react";
import { useUi } from "@/stores/ui";

/** Below this width of the window the page needs the room more than the words of the sidebar. */
const NARROW = "(max-width: 1000px)";
/** Set while the window folded the sidebar, not the user; kept, so the next start in a wide window unfolds it. */
const KEY = "forge.sidebarFolded";

function follow(narrow: boolean) {
  const { sidebarCollapsed, toggleSidebar } = useUi.getState();
  if (narrow && !sidebarCollapsed) {
    localStorage.setItem(KEY, "1");
    toggleSidebar(true);
  } else if (!narrow && localStorage.getItem(KEY)) {
    localStorage.removeItem(KEY);
    toggleSidebar(false);
  }
}

/** Folds the sidebar to its rail when the window becomes narrow and brings it back when it grows. In between Ctrl+B decides. */
export function useNarrowFold() {
  useEffect(() => {
    const query = window.matchMedia?.(NARROW);
    if (!query) return;
    const change = () => follow(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
}
