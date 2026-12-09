import { create } from "zustand";
import type { FolderMove } from "@forge/protocol";

/** move: folders move along; keep: only the group changes; cancel: nothing happens */
export type FolderMoveAnswer = "move" | "keep" | "cancel";

interface FolderMoveAsk {
  /** the target group; null: out of the group, back into the folder for new projects */
  group: string | null;
  moves: FolderMove[];
  resolve: (answer: FolderMoveAnswer) => void;
}

interface ProjectFolderDialogs {
  ask: FolderMoveAsk | null;
  /** the missing project whose folder is set again */
  relocate: { id: string; name: string; path: string } | null;
  askMove: (group: string | null, moves: FolderMove[]) => Promise<FolderMoveAnswer>;
  answer: (a: FolderMoveAnswer) => void;
  openRelocate: (p: { id: string; name: string; path: string }) => void;
  closeRelocate: () => void;
}

/** Dialogs of components/projects/ProjectFolderDialogs.tsx: the question before a folder moves, and setting a missing folder. */
export const useProjectFolderDialogs = create<ProjectFolderDialogs>((set, get) => ({
  ask: null,
  relocate: null,
  askMove: (group, moves) =>
    new Promise((resolve) => {
      // A question still open is answered with cancel: only one at a time.
      get().ask?.resolve("cancel");
      set({ ask: { group, moves, resolve } });
    }),
  answer: (a) => {
    get().ask?.resolve(a);
    set({ ask: null });
  },
  openRelocate: (p) => set({ relocate: { id: p.id, name: p.name, path: p.path } }),
  closeRelocate: () => set({ relocate: null }),
}));
