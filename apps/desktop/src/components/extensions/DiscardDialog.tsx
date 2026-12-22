import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";

/** Asked before switching away from a file with unsaved changes. */
export function DiscardDialog({ open, onClose, onDiscard }: { open: boolean; onClose: () => void; onDiscard: () => void }) {
  return (
    <ConfirmDialog open={open} onOpenChange={(o) => !o && onClose()} title={t.ui.discard.title} description={t.ui.discard.description} confirmLabel={t.ui.discard.confirm} danger onConfirm={onDiscard} />
  );
}
