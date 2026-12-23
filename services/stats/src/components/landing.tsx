import { ArrowRight, Download } from "lucide-react";
import type { Totals } from "@/lib/db";
import { DOWNLOAD_PAGE, REPO_URL } from "@/lib/constants";
import { localePath, type Locale, type LocaleBase } from "@/lib/i18n";
import { i18n } from "@/lib/messages";
import { Faq } from "./landing/faq";
import { Appear, LitCard, RisingWords } from "./landing/scroll";
import { Smithy } from "./landing/smithy";
import { AgentsGraph, Approval, Call, Palette, Profiles, Schemes } from "./landing/visuals";
import { CountUp } from "./motion";
import { GithubMark } from "./nav";

/** The start page: the title above a living smithy, agents, four parts, the color schemes, figures, questions. */
export function Landing({ locale, base, totals }: { locale: Locale; base: LocaleBase; totals: Totals | null }) {
  const { t } = i18n(locale);
  const l = t.landing;
  const c = totals?.counters;
  return (
    <main className="landing">
      <section className="hero">
        <div className="container hero-text">
          <h1 className="hero-title">
            <span>
              <RisingWords text={l.title} />
            </span>
            <span>
              <RisingWords text={l.titleAccent} delay={140} />
            </span>
          </h1>
          <p className="hero-lead rise" style={{ animationDelay: "420ms" }}>
            {l.lead}
          </p>
          <div className="hero-actions rise" style={{ animationDelay: "520ms" }}>
            <a className="btn btn-light btn-lg" href={DOWNLOAD_PAGE}>
              <Download aria-hidden />
              {l.download}
            </a>
            <a className="btn btn-lg" href={REPO_URL}>
              <GithubMark />
              {l.source}
            </a>
          </div>
        </div>
        <Smithy />
      </section>

      <section className="landing-section landing-agents band" aria-labelledby="agents-title">
        <Appear className="container landing-head">
          <h2 id="agents-title">{l.agents.title}</h2>
          <p>{l.agents.text}</p>
        </Appear>
        <div className="container">
          <AgentsGraph />
        </div>
      </section>

      <section className="container landing-section" aria-labelledby="control-title">
        <Appear className="landing-head">
          <h2 id="control-title">{l.control.title}</h2>
          <p>{l.control.text}</p>
        </Appear>
        <div className="lits">
          {[
            { id: "approval", title: l.approval.title, text: l.approval.text, visual: <Approval /> },
            { id: "profiles", title: l.profiles.title, text: l.profiles.text, visual: <Profiles /> },
            { id: "search", title: l.search.title, text: l.search.text, visual: <Palette /> },
            { id: "phone", title: l.phone.title, text: l.phone.text, visual: <Call /> },
          ].map(({ id, title, text, visual }, i) => (
            <Appear key={id} className={`lit-${id}`} delay={(i % 2) * 0.1}>
              <LitCard>
                <h3>{title}</h3>
                <p>{text}</p>
                <div className="lit-visual">{visual}</div>
              </LitCard>
            </Appear>
          ))}
        </div>
      </section>

      <section className="container landing-section band" aria-labelledby="schemes-title">
        <Appear className="landing-head">
          <h2 id="schemes-title">{l.schemes.title}</h2>
          <p>{l.schemes.text}</p>
        </Appear>
        <Schemes />
      </section>

      {c && c.sessions > 0 && (
        <section className="container landing-section" aria-labelledby="numbers-title">
          <h2 id="numbers-title" className="sr-only">
            {l.numbers.title}
          </h2>
          <dl className="numbers">
            {[
              [l.numbers.tokens, c.tokensInput + c.tokensOutput + c.tokensCacheRead + c.tokensCacheWrite],
              [l.numbers.tools, c.toolCalls],
              [l.numbers.agents, c.agentsMerged],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dd>
                  <CountUp value={value as number} />
                </dd>
                <dt>{label}</dt>
              </div>
            ))}
          </dl>
          <a className="landing-link" href={localePath("/stats", base)}>
            {l.liveStats} <ArrowRight aria-hidden />
          </a>
        </section>
      )}

      <section className="container landing-section band" id="faq" aria-labelledby="faq-title">
        <Appear className="landing-head">
          <h2 id="faq-title">{l.faq.title}</h2>
        </Appear>
        <Faq />
      </section>

      <section className="container landing-section" aria-labelledby="closing-title">
        <Appear>
          <div className="closing">
            <svg viewBox="0 0 744 559" aria-hidden>
              <path d="M158 194H337Q343 194 347 190L396 131Q410 114 432 114H644L736 10Q740 4 732 4H462Q447 4 432 9L267 64Q255 68 248 78L154 186Q149 194 158 194Z" />
              <path d="M14 218H638Q647 218 652 226L694 302Q700 314 688 315L512 316C484 320 474 340 478 355C481 370 487 382 495 392L620 545Q627 555 614 555H126Q112 555 122 546L242 453C262 437 271 420 269 402C267 375 247 350 207 338C152 322 82 302 42 274C17 256 4 240 4 228Q4 218 14 218Z" />
            </svg>
            <h2 id="closing-title">{t.download.title}</h2>
            <p>{t.download.lead}</p>
            <a className="btn btn-light btn-lg" href={DOWNLOAD_PAGE}>
              <Download aria-hidden />
              {l.download}
            </a>
          </div>
        </Appear>
      </section>
    </main>
  );
}
