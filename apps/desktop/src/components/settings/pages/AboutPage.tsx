import { PUBLISHER, STATS_PAGE_URL } from "@forge/protocol";
import { openExternal } from "@/lib/native";
import { Group, SwitchRow } from "../layout";
import type { PageProps } from "../sections";
import { t } from "@/i18n";

const sv = t.views.settings;

export function AboutPage({ s, save }: PageProps) {
  return (
    <>
      <Group title={sv.publisherTitle}>
        <div className="flex flex-col gap-2 px-4 py-3.5 text-body">
          <p>
            {sv.publisherText(PUBLISHER.name, PUBLISHER.license)}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
            {(
              [
                ["vanturis.de", PUBLISHER.site],
                [sv.linkImprint, PUBLISHER.imprint],
                [sv.linkPrivacy, PUBLISHER.privacy],
                [sv.linkSource, PUBLISHER.source],
              ] as const
            ).map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={(e) => {
                  e.preventDefault();
                  void openExternal(href);
                }}
                className="underline hover:text-fg"
              >
                {label}
              </a>
            ))}
          </div>
        </div>
      </Group>
      <Group title={sv.privacyTitle}>
        <SwitchRow
          label={sv.usageStatsLabel}
          description={
            <>
              {sv.usageStatsText}{" "}
              <a
                href={STATS_PAGE_URL}
                onClick={(e) => {
                  e.preventDefault();
                  void openExternal(STATS_PAGE_URL);
                }}
                className="underline hover:text-fg"
              >
                {sv.usageStatsLink}
              </a>
            </>
          }
          checked={s.usageStats}
          onChange={(v) => void save({ usageStats: v, usageStatsAsked: true })}
        />
        <ul className="list-disc space-y-1.5 py-3.5 pl-9 pr-4 text-body text-muted">
          <li>{sv.privacyLocal}</li>
          <li>{sv.privacyPhone}</li>
          <li>{sv.privacySecrets}</li>
          <li>{sv.privacyCredentials}</li>
        </ul>
      </Group>
    </>
  );
}
