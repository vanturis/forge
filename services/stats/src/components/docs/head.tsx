"use client";

import { usePathname } from "next/navigation";
import { RisingWords } from "../landing/scroll";
import { PageHead } from "../landing/room";
import { useI18n } from "../locale";
import { SearchButton } from "./search";

export interface HeadText {
  group: string;
  title: string;
  lead: string;
}

/**
 * The library above every page of the docs. It belongs to the layout: going to another page changes the words, and
 * the robot at the shelves goes on with what it is doing.
 */
export function DocsHead({ pages }: { pages: Record<string, HeadText> }) {
  const d = useI18n().t.docs;
  const slug = /\/docs\/([a-z0-9-]+)$/.exec(usePathname())?.[1];
  const page = slug ? pages[slug] : undefined;
  return (
    <PageHead room="library">
      <div key={slug ?? ""}>
        {page && <p className="page-head-crumb rise">{page.group}</p>}
        <h1>
          <RisingWords text={page?.title ?? d.title} />
        </h1>
        <p className="rise" style={{ animationDelay: "260ms" }}>
          {page?.lead ?? d.lead}
        </p>
        {!page && (
          <div className="rise" style={{ animationDelay: "380ms" }}>
            <SearchButton large />
          </div>
        )}
      </div>
    </PageHead>
  );
}
