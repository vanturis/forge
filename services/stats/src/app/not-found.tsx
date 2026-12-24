import { ArrowLeft } from "lucide-react";
import { PageHead } from "@/components/landing/room";
import { RisingWords } from "@/components/landing/scroll";
import { localePath } from "@/lib/i18n";
import { getRoute } from "@/lib/locale-server";
import { i18n } from "@/lib/messages";

export default async function NotFound() {
  const { locale, base } = await getRoute();
  const { t } = i18n(locale);
  return (
    <main className="page-alone">
      <PageHead room="cellar">
        <h1>
          <RisingWords text={t.notFound.title} />
        </h1>
        <p>{t.notFound.text}</p>
        <a className="btn btn-primary" href={localePath("/", base)}>
          <ArrowLeft aria-hidden />
          {t.notFound.back}
        </a>
      </PageHead>
    </main>
  );
}
