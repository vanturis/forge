import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import logo from "@/assets/forge-wordmark.png";
import { donations, type Donations } from "@/lib/donations";
import { SupportButton } from "@/components/donations";
import { Footer } from "@/components/footer";
import { BackToTop, ScrollMark, TopLinks } from "@/components/nav";
import { DOWNLOAD_PAGE } from "@/lib/constants";
import { LanguageSwitch, LocaleProvider } from "@/components/locale";
import { localePath, type LocaleBase } from "@/lib/i18n";
import { getLocale, getRoute } from "@/lib/locale-server";
import { i18n } from "@/lib/messages";
import { siteMetadata } from "@/lib/seo";
import "@fontsource-variable/mona-sans/wdth.css";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./globals.css";
import "./pages.css";
import "./landing.css";

export async function generateMetadata(): Promise<Metadata> {
  return siteMetadata(await getLocale());
}

// The app has only its dark theme; the page follows it.
export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0b0b0c",
};

/** What the support dialog shows as given so far; left out without a Stripe key or when Stripe fails. */
async function donated(): Promise<Donations | null> {
  try {
    return await donations();
  } catch (err) {
    console.error("donations failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** The wordmark (944 x 184): the mark and FORGE, without the line below it. */
function Logo({ label, height, base }: { label: string; height: number; base: LocaleBase }) {
  return (
    <a href={localePath("/", base)} className="logo" aria-label={label}>
      <img src={logo.src} width={Math.round((height * 944) / 184)} height={height} alt="" />
    </a>
  );
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [given, { locale, base }] = await Promise.all([donated(), getRoute()]);
  const { t } = i18n(locale);
  return (
    <html lang={locale}>
      <body>
        <LocaleProvider locale={locale} base={base}>
          {/* Without JavaScript nothing scrolls into view: show the charts as they are. */}
          <noscript>
            <style>{".reveal{opacity:1;transform:none}.reveal .col-bar,.reveal .share-fill{animation:none}.reveal .area{opacity:1}[data-appear]{opacity:1!important;transform:none!important;filter:none!important}"}</style>
          </noscript>
          <ScrollMark />
          <header className="topbar">
            <div className="container">
              <div className="topbar-inner">
                <Logo label={t.header.home} height={28} base={base} />
                <nav className="topbar-nav" aria-label={t.header.nav}>
                  <TopLinks />
                  <SupportButton donations={given} />
                  <LanguageSwitch />
                  <a className="btn btn-primary" href={DOWNLOAD_PAGE}>
                    {t.header.download}
                  </a>
                </nav>
              </div>
            </div>
          </header>
          {children}
          <Footer locale={locale} base={base} />
          <BackToTop />
        </LocaleProvider>
      </body>
    </html>
  );
}
