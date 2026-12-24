import type { StaticImageData } from "next/image";
import designDe from "@/assets/shots/design-de-1600.webp";
import designEn from "@/assets/shots/design-en-1600.webp";
import gitDe from "@/assets/shots/git-de-1600.webp";
import gitEn from "@/assets/shots/git-en-1600.webp";
import providersDe from "@/assets/shots/providers-de-1600.webp";
import providersEn from "@/assets/shots/providers-en-1600.webp";
import sessionDe from "@/assets/shots/session-de-1600.webp";
import sessionEn from "@/assets/shots/session-en-1600.webp";
import splitDe from "@/assets/shots/split-de-1600.webp";
import splitEn from "@/assets/shots/split-en-1600.webp";
import startDe from "@/assets/shots/start-de-1600.webp";
import startEn from "@/assets/shots/start-en-1600.webp";
import type { Shot } from "@/content/docs/types";
import type { Locale } from "@/lib/i18n";

/** Screenshots of the app, made by scripts/shots.mjs from those of the README. */
export const SHOTS: Record<Shot, Record<Locale, StaticImageData>> = {
  start: { de: startDe, en: startEn },
  session: { de: sessionDe, en: sessionEn },
  split: { de: splitDe, en: splitEn },
  git: { de: gitDe, en: gitEn },
  providers: { de: providersDe, en: providersEn },
  design: { de: designDe, en: designEn },
};
