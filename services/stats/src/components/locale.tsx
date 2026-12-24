"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import { setLocale } from "@/app/actions";
import { DEFAULT_LOCALE, LOCALES, sitePage, type Locale, type LocaleBase } from "@/lib/i18n";
import { i18n, LANGUAGE_NAMES } from "@/lib/messages";
import { Flag } from "./pixel-art";

const LocaleContext = createContext<{ locale: Locale; base: LocaleBase }>({ locale: DEFAULT_LOCALE, base: "" });

/** Set once in the root layout from the path, cookie or Accept-Language, so client components render the language the server did. */
export function LocaleProvider({ locale, base, children }: { locale: Locale; base: LocaleBase; children: ReactNode }) {
  return <LocaleContext.Provider value={{ locale, base }}>{children}</LocaleContext.Provider>;
}

export function useI18n() {
  return i18n(useContext(LocaleContext).locale);
}

/** "/de" or "/en" on pages with the language in the path, "" otherwise; links stay in that language. */
export function useLocaleBase(): LocaleBase {
  return useContext(LocaleContext).base;
}

/**
 * The languages as flags, the current one bright. A form with one submit button per language: it posts to
 * the server action even without JavaScript, and the server renders the page again in the chosen language.
 */
export function LanguageSwitch() {
  const { locale, t } = useI18n();
  const base = useLocaleBase();
  // On /de and /en pages the switch goes to the same page in the other language.
  const page = sitePage(usePathname());
  return (
    <form action={setLocale} className="lang-switch" role="group" aria-label={t.language.label}>
      {base && <input type="hidden" name="page" value={page} />}
      {LOCALES.map((l) => (
        <LanguageButton key={l} locale={l} current={locale} />
      ))}
    </form>
  );
}

function LanguageButton({ locale, current }: { locale: Locale; current: Locale }) {
  const { pending, data } = useFormStatus();
  // While the server renders, the clicked one already shows as chosen.
  const chosen = pending && data ? data.get("locale") === locale : locale === current;
  return (
    <button
      type="submit"
      name="locale"
      value={locale}
      className={chosen ? "lang-btn lang-btn-on" : "lang-btn"}
      aria-pressed={chosen}
      aria-label={LANGUAGE_NAMES[locale]}
      title={LANGUAGE_NAMES[locale]}
      lang={locale}
    >
      <Flag locale={locale} />
    </button>
  );
}
