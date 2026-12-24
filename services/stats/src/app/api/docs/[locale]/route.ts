import { docsIndex } from "@/lib/docs/entries";
import { isLocale, LOCALES } from "@/lib/i18n";

// Part of the build: the search index changes only with the docs.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function GET(_req: Request, ctx: RouteContext<"/api/docs/[locale]">) {
  const { locale } = await ctx.params;
  if (!isLocale(locale)) return new Response(null, { status: 404 });
  return Response.json(docsIndex(locale));
}
