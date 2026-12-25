import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LanguageSelect } from "@/components/settings/LanguageSelect";
import { pickFolder } from "@/lib/native";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { Group, Row, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { t } from "@/i18n";

const sv = t.views.settings;

export function GeneralPage({ s, save }: PageProps) {
  return (
    <>
      <Group title={sv.basicsTitle}>
        <Row label={t.settings.language} description={t.settings.languageHint}>
          <LanguageSelect className="w-64" />
        </Row>
        <Row label={sv.projectDirLabel} description={sv.projectDirDescription} stacked>
          <div className="flex gap-2">
            <Input value={s.defaultProjectDir ?? ""} readOnly placeholder={sv.notSet} className="font-mono text-small" />
            <Button
              onClick={async () => {
                try {
                  const p = await pickFolder(sv.pickProjectDir, s.defaultProjectDir);
                  if (p) void save({ defaultProjectDir: p });
                } catch (e) {
                  toast.error(sv.folderDialogFailed, errorMessage(e));
                }
              }}
            >
              <FolderOpen className="h-3.5 w-3.5" /> {sv.choose}
            </Button>
          </div>
        </Row>
      </Group>
      <Group title={sv.inputTitle}>
        <SwitchRow
          label={sv.enterSends}
          description={s.enterToSend ? sv.enterSendsOn : sv.enterSendsOff}
          checked={s.enterToSend}
          onChange={(v) => void save({ enterToSend: v })}
        />
        <SwitchRow
          label={sv.focusChat}
          description={sv.focusChatDescription}
          checked={s.focusChat}
          onChange={(v) => void save({ focusChat: v })}
        />
        <SwitchRow
          label={sv.inlineImages}
          description={sv.inlineImagesDescription}
          checked={s.inlineImages}
          onChange={(v) => void save({ inlineImages: v })}
        />
      </Group>
      <Group title={sv.windowTitle}>
        <SwitchRow
          label={sv.alwaysOnTopLabel}
          description={sv.alwaysOnTopDescription}
          checked={s.alwaysOnTop}
          onChange={(v) => void save({ alwaysOnTop: v })}
        />
        <SwitchRow
          label={sv.askPushOnCloseLabel}
          description={sv.askPushOnCloseDescription}
          checked={s.askPushOnClose}
          onChange={(v) => void save({ askPushOnClose: v })}
        />
      </Group>
    </>
  );
}
