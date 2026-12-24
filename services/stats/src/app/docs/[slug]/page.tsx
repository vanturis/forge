import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Link2 } from "lucide-react";
import { Blocks } from "@/components/docs/blocks";
import { Reveal } from "@/components/motion";
import { OnThisPage } from "@/components/docs/menu";
import { DOC_ORDER, DOCS, isDocSlug, type DocSlug } from "@/content/docs";
import { FEEDBACK_URL } from "@/lib/constants";
import { localePath } from "@/lib/i18n";
import { getRoute } from "@/lib/locale-server";
import { i18n } from "@/lib/messages";
import { docsJsonLd, jsonLdScript, pageMetadata } from "@/lib/seo";

async function slugOf(params: Promise<{ slug: string }>): Promise<DocSlug> {
  const { slug } = await params;
  return isDocSlug(slug) ? slug : notFound();
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const slug = await slugOf(params);
  const { locale, base } = await getRoute();
  const page = DOCS[slug][locale];
  return pageMetadata(`/docs/${slug}`, locale, base, { title: `${page.title} | ${i18n(locale).t.docs.metaName}`, description: page.lead });
}

export default async function DocsArticle({ params }: PageProps<"/docs/[slug]">) {
  const slug = await slugOf(params);
  const { locale, base } = await getRoute();
  const d = i18n(locale).t.docs;
  const doc = DOCS[slug];
  const page = doc[locale];
  const at = DOC_ORDER.indexOf(slug);
  const prev = DOC_ORDER[at - 1];
  const next = DOC_ORDER[at + 1];
  return (
    <>
      <main className="docs-article" key={slug}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(slug, locale, base)) }} />
        <div className="doc-body">
          {doc.sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <Reveal>
              <h2 id={`${s.id}-title`}>
                {s[locale].title}
                <a href={`#${s.id}`} aria-label={d.linkTo(s[locale].title)}>
                  <Link2 aria-hidden />
                </a>
              </h2>
              <Blocks body={s[locale].body} locale={locale} base={base} />
              </Reveal>
            </section>
          ))}
        </div>
        <footer className="docs-end">
          <p>
            {d.help} <a href={FEEDBACK_URL}>{d.helpLink}</a>
          </p>
          <nav aria-label={d.menu}>
            {prev && (
              <Link href={localePath(`/docs/${prev}`, base)} prefetch={false} rel="prev">
                <small>{d.previous}</small>
                <span>
                  <ArrowLeft aria-hidden />
                  {DOCS[prev][locale].title}
                </span>
              </Link>
            )}
            {next && (
              <Link href={localePath(`/docs/${next}`, base)} prefetch={false} rel="next">
                <small>{d.next}</small>
                <span>
                  {DOCS[next][locale].title}
                  <ArrowRight aria-hidden />
                </span>
              </Link>
            )}
          </nav>
        </footer>
      </main>
      <OnThisPage sections={doc.sections.map((s) => ({ id: s.id, title: s[locale].title }))} />
    </>
  );
}
