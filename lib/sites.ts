import { content } from "@/lib/content";
import { DECLARED_WAYS, type Declared, type DeclaredWay, type Site } from "@/lib/ora/types";
import { fill } from "@/lib/template";

export type SitesContent = typeof content.pages.sites;

/** What a row says its file declares, ready to render as text. */
export type SiteDeclared =
  | { kind: "not_recorded" }
  | {
      kind: "recorded";
      /** "Version 1.0", or the words for a file with no readable version. */
      versionText: string;
      /** True for a 0.x file: a 1.0 assistant won't use it (spec 3.4). */
      oldVersion: boolean;
      /** The ways in the file lists, as short labels, in DECLARED_WAYS order. */
      ways: Array<{ key: DeclaredWay; label: string }>;
      /** Said when the file sets `web.disabled`: it asks assistants not to browse (spec 6). Null otherwise. */
      webDisabledText: string | null;
      /** Said when the file lists UCP Ask without the UCP extension (see ucpWithoutExtension). Null otherwise. */
      ucpText: string | null;
    };

export interface SiteRow {
  domain: string;
  /** Machine-readable date for <time dateTime>, YYYY-MM-DD in UTC. */
  isoDate: string;
  /** Plain date for people, such as "10 October 2026". */
  firstSeen: string;
  /** Path of the domain's result page on this site. */
  href: string;
  declared: SiteDeclared;
  /** The ways in the file lists, for the filter. Empty when not recorded. */
  wayKeys: readonly DeclaredWay[];
}

/** The list's filter, read from the page's query string. */
export interface SitesFilter {
  /** Lowercase text the domain must contain, or "" for any. */
  q: string;
  /** A way in the file must list, or null for any. */
  cap: DeclaredWay | null;
}

export const NO_FILTER: SitesFilter = { q: "", cap: null };

export type SitesView =
  | { kind: "unavailable" }
  | { kind: "empty" }
  | {
      kind: "list";
      /** The rows the filter keeps, newest first. */
      rows: SiteRow[];
      /** Every row, before the filter. */
      total: number;
      filter: SitesFilter;
      /** "12 of 340 sites", or "340 sites" with no filter. */
      countText: string;
    };

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** A domain is at most 253 characters, so a longer search can match nothing a shorter one would not. */
const MAX_QUERY_LENGTH = 253;

/** Format an ISO time as a plain UTC date, or null when it is not a date. */
export function formatFirstSeen(iso: string): { isoDate: string; text: string } | null {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  const date = new Date(time);
  const month = date.getUTCMonth();
  const isoDate = `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  return { isoDate, text: `${date.getUTCDate()} ${MONTHS[month]} ${date.getUTCFullYear()}` };
}

/** True for a "0.x" version: an older draft no 1.0 assistant uses (spec 3.4). */
export function isDraftVersion(version: string | null): boolean {
  return version !== null && version.startsWith("0.");
}

/**
 * Whether a declared block lists one way in. A company agent is any
 * conversation protocol. The website counts when the file lists `web` and
 * does not disable it: a disabled website asks assistants not to browse, so
 * it is no way in (pages say so separately).
 */
function hasWay(declared: Declared, way: DeclaredWay): boolean {
  switch (way) {
    case "company_agent":
      return declared.conversation_protocols.length > 0;
    case "website":
      return declared.website && !declared.web_disabled;
    default:
      return declared[way];
  }
}

/**
 * True when the file lists UCP Ask as a conversation protocol but not the
 * UCP extension at version 1, so assistants won't use UCP Ask (UCP extension
 * 3 and 5; Ora's row T0-39). `extensions` names only extensions listed at a
 * version assistants use.
 */
export function ucpWithoutExtension(declared: Declared): boolean {
  return declared.conversation_protocols.includes("ucp") && !declared.extensions.includes("ucp");
}

/** The ways in a declared block lists, in the order the pages show them. */
export function declaredWays(declared: Declared | null): DeclaredWay[] {
  return declared ? DECLARED_WAYS.filter((way) => hasWay(declared, way)) : [];
}

function siteDeclared(declared: Declared | null, t: SitesContent): SiteDeclared {
  if (!declared) return { kind: "not_recorded" };
  const version = declared.protocol_version;
  return {
    kind: "recorded",
    versionText: version === null ? t.noVersion : fill(t.version, { version }),
    oldVersion: isDraftVersion(version),
    ways: declaredWays(declared).map((key) => ({ key, label: t.ways[key] })),
    webDisabledText: declared.web_disabled ? t.webDisabled : null,
    ucpText: ucpWithoutExtension(declared) ? t.ucpWithoutExtension : null,
  };
}

/**
 * Rows newest first by the date each site was first seen, the date the row
 * shows; sites first seen at the same moment go by domain. Ora sends the
 * list by `last_seen`, so the order is set here. A row whose date cannot be
 * read is left out.
 */
export function buildSiteRows(sites: readonly Site[], t: SitesContent = content.pages.sites): SiteRow[] {
  const dated: Array<{ time: number; row: SiteRow }> = [];
  for (const site of sites) {
    const seen = formatFirstSeen(site.first_seen);
    if (!seen) continue;
    dated.push({
      time: Date.parse(site.first_seen),
      row: {
        domain: site.domain,
        isoDate: seen.isoDate,
        firstSeen: seen.text,
        href: `/audit/${encodeURIComponent(site.domain)}`,
        declared: siteDeclared(site.declared, t),
        wayKeys: declaredWays(site.declared),
      },
    });
  }
  dated.sort((a, b) => b.time - a.time || (a.row.domain < b.row.domain ? -1 : a.row.domain > b.row.domain ? 1 : 0));
  return dated.map(({ row }) => row);
}

type QueryValue = string | string[] | undefined;

/** The first value of a query parameter, as Next passes it. */
function first(value: QueryValue): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * The filter from the query string. `q` is trimmed and lowercased; `cap`
 * counts only when it names one of the ways in, and anything else reads as
 * no filter.
 */
export function parseSitesFilter(params: Readonly<Record<string, QueryValue>>): SitesFilter {
  const q = first(params.q).trim().toLowerCase().slice(0, MAX_QUERY_LENGTH);
  const cap = first(params.cap);
  return { q, cap: (DECLARED_WAYS as readonly string[]).includes(cap) ? (cap as DeclaredWay) : null };
}

/** Whether the filter narrows the list at all. */
export function isFiltered(filter: SitesFilter): boolean {
  return filter.q !== "" || filter.cap !== null;
}

/** The rows the filter keeps. A row with nothing recorded never matches a way in. */
export function filterSiteRows(rows: readonly SiteRow[], filter: SitesFilter): SiteRow[] {
  return rows.filter(
    (row) => (filter.q === "" || row.domain.includes(filter.q)) && (filter.cap === null || row.wayKeys.includes(filter.cap)),
  );
}

/** "340 sites" with no filter, "12 of 340 sites" with one. */
export function countText(shown: number, total: number, filtered: boolean, t: SitesContent = content.pages.sites): string {
  const c = t.count;
  if (!filtered) return total === 1 ? c.allOne : fill(c.all, { n: total });
  return fill(total === 1 ? c.someOfOne : c.some, { shown, total });
}

/** What the page shows: null from Ora means unavailable, no rows means empty. */
export function buildSitesView(
  sites: readonly Site[] | null,
  filter: SitesFilter = NO_FILTER,
  t: SitesContent = content.pages.sites,
): SitesView {
  if (sites === null) return { kind: "unavailable" };
  const all = buildSiteRows(sites, t);
  if (all.length === 0) return { kind: "empty" };
  const rows = filterSiteRows(all, filter);
  return {
    kind: "list",
    rows,
    total: all.length,
    filter,
    countText: countText(rows.length, all.length, isFiltered(filter), t),
  };
}
