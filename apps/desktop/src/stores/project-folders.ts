import { create } from "zustand";
import type { FolderMove } from "@forge/protocol";

/** move: folders move along; keep: only the group changes; cancel: nothing happens */
export type FolderMoveAnswer = "move" | "keep" | "cancel";

interface FolderMoveAsk {
  /** assign: the group changes, "keep" changes only the group; sort: folders of grouped projects go into their group folders */
  mode: "assign" | "sort";
  /** the target group; null: out of the group (assign) or all groups (sort) */
  group: string | null;
  moves: FolderMove[];
  resolve: (answer: FolderMoveAnswer) => void;
}

interface ProjectFolderDialogs {
  ask: FolderMoveAsk | null;
  /** the missing project whose folder is set again */
  relocate: { id: string; name: string; path: string } | null;
  askMove: (group: string | null, moves: FolderMove[], mode?: "assign" | "sort") => Promise<FolderMoveAnswer>;
  answer: (a: FolderMoveAnswer) => void;
  openRelocate: (p: { id: string; name: string; path: string }) => void;
  closeRelocate: () => void;
}

/** Dialogs of components/projects/ProjectFolderDialogs.tsx: the question before a folder moves, and setting a missing folder. */
export const useProjectFolderDialogs = create<ProjectFolderDialogs>((set, get) => ({
  ask: null,
  relocate: null,
  askMove: (group, moves, mode = "assign") =>
    new Promise((resolve) => {
      // A question still open is answered with cancel: only one at a time.
      get().ask?.resolve("cancel");
      set({ ask: { mode, group, moves, resolve } });
    }),
  answer: (a) => {
    get().ask?.resolve(a);
    set({ ask: null });
  },
  openRelocate: (p) => set({ relocate: { id: p.id, name: p.name, path: p.path } }),
  closeRelocate: () => set({ relocate: null }),
}));
