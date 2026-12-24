import logo from "@/assets/forge-wordmark.png";
import { DOWNLOAD_PAGE, FEEDBACK_URL, REPO_URL } from "@/lib/constants";
import { localePath, type Locale, type LocaleBase } from "@/lib/i18n";
import { i18n } from "@/lib/messages";

const IMPRINT_URL = "https://vanturis.de/impressum";
const PRIVACY_URL = "https://vanturis.de/datenschutz";

/** Links in three columns, the small print, and the name across the whole page. */
export function Footer({ locale, base }: { locale: Locale; base: LocaleBase }) {
  const { t } = i18n(locale);
  const f = t.footer;
  const columns = [
    {
      title: "FORGE",
      links: [
        [t.header.download, DOWNLOAD_PAGE],
        [f.docs, localePath("/docs", base)],
        [t.header.liveStats, localePath("/stats", base)],
        [t.header.changelog, localePath("/changelog", base)],
      ],
    },
    {
      title: f.project,
      links: [
        [t.header.github, REPO_URL],
        [f.feedback, FEEDBACK_URL],
      ],
    },
    {
      title: "Vanturis",
      links: [
        [f.imprint, IMPRINT_URL],
        [f.privacy, PRIVACY_URL],
        ["vanturis.de", "https://vanturis.de"],
      ],
    },
  ] as const;
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <a href={localePath("/", base)} className="logo" aria-label={t.header.home}>
              <img src={logo.src} width={144} height={28} alt="" />
            </a>
            <p>{f.builtWith}</p>
            <p>{f.nameNote}</p>
          </div>
          <nav className="footer-nav" aria-label={t.header.nav}>
            {columns.map((c) => (
              <div key={c.title}>
                <h2>{c.title}</h2>
                <ul>
                  {c.links.map(([label, href]) => (
                    <li key={href}>
                      <a href={href}>{label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="footer-small">
          <p>{f.license}</p>
          <p>{f.disclaimer}</p>
        </div>
      </div>
      <div className="footer-word" aria-hidden>
        FORGE
      </div>
    </footer>
  );
}
