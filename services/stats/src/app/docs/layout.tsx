import type { ReactNode } from "react";
import { DocsHead } from "@/components/docs/head";
import { DocsMenu } from "@/components/docs/menu";
import { DocsSearch } from "@/components/docs/search";
import { DOC_GROUPS, DOCS } from "@/content/docs";
import { getLocale } from "@/lib/locale-server";
import "../docs.css";

export default async function DocsLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const groups = DOC_GROUPS.map((g) => ({ title: g.title[locale], pages: g.pages.map((slug) => ({ slug, title: DOCS[slug][locale].title })) }));
  const heads = Object.fromEntries(DOC_GROUPS.flatMap((g) => g.pages.map((slug) => [slug, { group: g.title[locale], title: DOCS[slug][locale].title, lead: DOCS[slug][locale].lead }])));
  return (
    <DocsSearch>
      <DocsHead pages={heads} />
      <div className="docs-ground band">
        <div className="container docs">
          <DocsMenu groups={groups} />
          {children}
        </div>
      </div>
    </DocsSearch>
  );
}
