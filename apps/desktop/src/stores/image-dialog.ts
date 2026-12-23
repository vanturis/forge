import { create } from "zustand";
import type { ImageReference } from "@forge/protocol";

export interface ReferenceItem {
  ref: ImageReference;
  name: string;
}

interface ImageDialogState {
  open: boolean;
  /** where an image is saved, and whose composer takes it; null outside a project */
  projectId: string | null;
  draftKey: string | null;
  references: ReferenceItem[];
  /** the job the dialog shows; it goes on when the dialog closes */
  runId: string | null;
  show: (o?: { projectId?: string | null; draftKey?: string | null; references?: ReferenceItem[] }) => void;
  setReferences: (fn: (cur: ReferenceItem[]) => ReferenceItem[]) => void;
  setRun: (runId: string | null) => void;
  close: () => void;
}

/** The dialog "Bild generieren" (components/providers/ImageDialog.tsx); composer, palette, menus and settings open it. */
export const useImageDialog = create<ImageDialogState>((set) => ({
  open: false,
  projectId: null,
  draftKey: null,
  references: [],
  runId: null,
  show: (o = {}) =>
    set((s) => ({
      open: true,
      projectId: o.projectId !== undefined ? o.projectId : s.projectId,
      draftKey: o.draftKey !== undefined ? o.draftKey : s.draftKey,
      // A picture to build on starts a new image; without one the dialog comes back as it was left.
      ...(o.references ? { references: o.references, runId: null } : {}),
    })),
  setReferences: (fn) => set((s) => ({ references: fn(s.references) })),
  setRun: (runId) => set({ runId }),
  close: () => set({ open: false }),
}));
