import type { Metadata } from "next";
import { Landing } from "@/components/landing";
import { getTotals, type Totals } from "@/lib/db";
import { getRoute } from "@/lib/locale-server";
import { homeJsonLd, jsonLdScript, pageMetadata } from "@/lib/seo";

// Language from the path (/de, /en), else from cookie and header per request.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, base } = await getRoute();
  return pageMetadata("/", locale, base);
}

/** The sums for the figures (cached five minutes); without them the page leaves the section out. */
async function totals(): Promise<Totals | null> {
  try {
    return await getTotals();
  } catch (err) {
    console.error("totals failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

export default async function Home() {
  const [{ locale, base }, sums] = await Promise.all([getRoute(), totals()]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd(locale, base)) }} />
      <Landing locale={locale} base={base} totals={sums} />
    </>
  );
}
