import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { content } from "@/lib/content";
import { getSites } from "@/lib/ora/client";
import { DECLARED_WAYS } from "@/lib/ora/types";
import { buildSitesView, isFiltered, parseSitesFilter, type SiteRow, type SitesFilter } from "@/lib/sites";
import "./sites.css";

// Rendered on every request, since the filter reads the query string. The
// sites list itself stays cached: the Ora client keeps it in Next's data
// cache for 300 seconds, matching Ora's own max-age, so a render costs no
// call to Ora inside that window, and a failed call is never cached.

const page = content.pages.sites;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: "/sites" },
};

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** A GET form, so the filter works without JavaScript. */
function SitesFilterForm({ filter }: { filter: SitesFilter }) {
  const f = page.filter;
  return (
    <form className="sites__filter" method="get" action="/sites" role="search" aria-label={f.label}>
      <div className="sites__field">
        <label htmlFor="sites-q">{f.q}</label>
        <input
          id="sites-q"
          className="sites__input"
          type="search"
          name="q"
          defaultValue={filter.q}
          maxLength={253}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      <div className="sites__field">
        <label htmlFor="sites-cap">{f.cap}</label>
        <select id="sites-cap" className="sites__input" name="cap" defaultValue={filter.cap ?? ""}>
          <option value="">{f.capAny}</option>
          {DECLARED_WAYS.map((key) => (
            <option key={key} value={key}>
              {page.ways[key]}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="button button--secondary sites__submit">
        {f.submit}
      </button>
    </form>
  );
}

/** What a row's file declares: its version and ways in, or that nothing is recorded yet. */
function Declared({ row }: { row: SiteRow }) {
  const declared = row.declared;
  if (declared.kind === "not_recorded") return <p className="sites__declared sites__muted">{page.notRecorded}</p>;
  return (
    <div className="sites__declared">
      <p className="sites__version">
        {declared.versionText}
        {declared.oldVersion && <span className="sites__old"> {page.oldVersion}</span>}
      </p>
      {declared.webDisabledText && <p className="sites__muted">{declared.webDisabledText}</p>}
      {declared.ucpText && <p className="sites__warning">{declared.ucpText}</p>}
      {declared.ways.length === 0 ? (
        <p className="sites__muted">{page.noWays}</p>
      ) : (
        <ul className="sites__ways" aria-label={page.waysLabel}>
          {declared.ways.map((way) => (
            <li key={way.key} className="sites__way">
              {way.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function SitesPage({ searchParams }: Props) {
  const [sites, params] = await Promise.all([getSites(), searchParams]);
  const view = buildSitesView(sites, parseSitesFilter(params));
  return (
    <div className="sites">
      <PageIntro heading={page.heading} lede={page.lede} />
      {view.kind === "unavailable" && <p className="sites__state">{page.unavailable}</p>}
      {view.kind === "empty" && (
        <p className="sites__state">
          {page.empty} <Link href={page.emptyLink.href}>{page.emptyLink.text}</Link>.
        </p>
      )}
      {view.kind === "list" && (
        <>
          <SitesFilterForm filter={view.filter} />
          <p className="sites__declared-note">{page.declaredNote}</p>
          <p className="sites__order">{page.order}</p>
          <p className="sites__count">
            {view.countText}
            {isFiltered(view.filter) && (
              <>
                {" "}
                <Link href="/sites">{page.filter.clear}</Link>
              </>
            )}
          </p>
          {view.rows.length === 0 ? (
            <p className="sites__state">{page.noMatch}</p>
          ) : (
            <ul className="sites__list" aria-label={page.listLabel}>
              {view.rows.map((row) => (
                <li key={row.domain} className="sites__row">
                  <span className="sites__domain">{row.domain}</span>
                  <span className="sites__meta">
                    {page.firstSeen} <time dateTime={row.isoDate}>{row.firstSeen}</time>
                  </span>
                  <Link href={row.href} className="sites__link">
                    {page.resultLinkText}
                    <span className="visually-hidden"> for {row.domain}</span>
                  </Link>
                  <Declared row={row} />
                </li>
              ))}
            </ul>
          )}
          <p className="sites__note">{page.note}</p>
        </>
      )}
      <p className="sites__arc">
        {page.arc.before}
        <a href={page.arc.href}>{page.arc.linkText}</a>
        {page.arc.after}
      </p>
    </div>
  );
}
