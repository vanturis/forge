import type { ReactNode } from "react";
import { Dialog } from "./dialog";

/** An image as large as the window allows, its name and what can be done with it below. */
export function LargeImage({ src, name, children, onClose }: { src: string; name: string; children?: ReactNode; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={name} hideHeader className="max-h-[94vh] w-fit max-w-[94vw]">
      <img src={src} alt={name} className="block min-h-0 max-w-full flex-auto object-contain" style={{ maxHeight: "calc(94vh - 4rem)" }} />
      <div className="flex shrink-0 items-center gap-2 px-4 py-3">
        <span className="min-w-0 flex-1 truncate text-small text-muted" title={name}>
          {name}
        </span>
        {children}
      </div>
    </Dialog>
  );
}
