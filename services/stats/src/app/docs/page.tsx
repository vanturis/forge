import type { Metadata } from "next";
import Link from "next/link";
import { PixelIcon } from "@/components/docs/pixel-icon";
import { Appear, LitCard } from "@/components/landing/scroll";
import { DOC_GROUPS, DOCS, POPULAR } from "@/content/docs";
import { localePath } from "@/lib/i18n";
import { getRoute } from "@/lib/locale-server";
import { i18n } from "@/lib/messages";
import { docsJsonLd, jsonLdScript, pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, base } = await getRoute();
  return pageMetadata("/docs", locale, base);
}

/** Start of the docs: the search, what most people look for, every topic. */
export default async function DocsHome() {
  const { locale, base } = await getRoute();
  const d = i18n(locale).t.docs;
  return (
    <main className="docs-home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(null, locale, base)) }} />
      <section aria-labelledby="docs-popular">
        <h2 id="docs-popular">{d.popular}</h2>
        <ul className="docs-popular">
          {POPULAR.map((slug, i) => (
            <li key={slug}>
              <Appear delay={(i % 3) * 0.08}>
                <LitCard>
                  <PixelIcon slug={slug} />
                  <h3>
                    <Link href={localePath(`/docs/${slug}`, base)} prefetch={false}>
                      {DOCS[slug][locale].title}
                    </Link>
                  </h3>
                  <p>{DOCS[slug][locale].lead}</p>
                </LitCard>
              </Appear>
            </li>
          ))}
        </ul>
      </section>
      <div className="docs-topics">
        {DOC_GROUPS.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`topic-${g.id}`}>
            <h2 id={`topic-${g.id}`}>{g.title[locale]}</h2>
            <ul>
              {g.pages.map((slug) => (
                <li key={slug}>
                  <Link href={localePath(`/docs/${slug}`, base)} prefetch={false}>
                    {DOCS[slug][locale].title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
