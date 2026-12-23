import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { playSound, playUiSound } from "@/lib/sounds";
import { Group, Row, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { t } from "@/i18n";

const sv = t.views.settings;
const SOUND_LABEL = { done: sv.soundDone, approval: sv.soundApproval, error: sv.soundError } as const;

export function NotificationsPage({ s, save }: PageProps) {
  return (
    <>
      <Group title={sv.notifyTitle}>
        <SwitchRow
          label={sv.notificationsLabel}
          description={sv.notificationsDescription}
          checked={s.desktopNotifications}
          onChange={(v) => void save({ desktopNotifications: v })}
        />
      </Group>
      <Group title={sv.soundTitle}>
        <Row label={sv.soundsLabel} description={sv.soundsDescription}>
          <div className="flex items-center gap-1">
            {(["done", "approval", "error"] as const).map((k) => (
              <Button key={k} size="icon-sm" variant="ghost" onClick={() => playSound(k)} aria-label={sv.soundPlay(SOUND_LABEL[k])} title={sv.soundPlay(SOUND_LABEL[k])}>
                <Volume2 className="h-3.5 w-3.5" />
              </Button>
            ))}
            <span className="ml-2">
              <Switch checked={s.sounds} onChange={(v) => void save({ sounds: v })} label={sv.soundsLabel} />
            </span>
          </div>
        </Row>
        <Row label={sv.uiSoundsLabel} description={sv.uiSoundsDescription}>
          <div className="flex items-center gap-1">
            <Button size="icon-sm" variant="ghost" onClick={() => playUiSound("switch")} aria-label={sv.uiSoundPlay} title={sv.uiSoundPlay}>
              <Volume2 className="h-3.5 w-3.5" />
            </Button>
            <span className="ml-2">
              <Switch
                checked={s.uiSounds}
                onChange={(v) => {
                  void save({ uiSounds: v });
                  if (v) playUiSound("switch");
                }}
                label={sv.uiSoundsLabel}
              />
            </span>
          </div>
        </Row>
      </Group>
    </>
  );
}
