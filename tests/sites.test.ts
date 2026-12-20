import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { content } from "@/lib/content";
import { parseSites } from "@/lib/ora/guards";
import {
  buildSiteRows,
  buildSitesView,
  countText,
  filterSiteRows,
  formatFirstSeen,
  isDraftVersion,
  parseSitesFilter,
} from "@/lib/sites";
import type { Declared, Site } from "@/lib/ora/types";

const fixtureSites = parseSites(JSON.parse(readFileSync(join(process.cwd(), "fixtures", "sites.json"), "utf8")));
if (!fixtureSites) throw new Error("fixtures/sites.json does not parse");

const t = content.pages.sites;

const NOTHING: Declared = {
  protocol_version: "1.0",
  mcp: false,
  openapi: false,
  conversation_protocols: [],
  website: false,
  web_disabled: false,
  browser_join: false,
  task_coverage: false,
  extensions: [],
};

function site(domain: string, declared: Partial<Declared> | null = null, seen = "2026-10-05T00:00:00Z"): Site {
  return { domain, first_seen: seen, last_seen: seen, declared: declared ? { ...NOTHING, ...declared } : null };
}

describe("buildSiteRows", () => {
  it("builds the fixture rows with a plain date, a result link and what each file declares", () => {
    expect(buildSiteRows(fixtureSites)).toEqual([
      {
        domain: "opt-out.example.com",
        isoDate: "2026-11-21",
        firstSeen: "21 November 2026",
        href: "/audit/opt-out.example.com",
        declared: {
          kind: "recorded",
          versionText: "Version 1.0",
          oldVersion: false,
          ways: [
            { key: "mcp", label: "MCP" },
            { key: "openapi", label: "HTTP API (OpenAPI)" },
            { key: "company_agent", label: "Company agent" },
            { key: "website", label: "Website" },
            { key: "browser_join", label: "Browser join" },
          ],
          webDisabledText: null,
          ucpText: null,
        },
        wayKeys: ["mcp", "openapi", "company_agent", "website", "browser_join"],
      },
      {
        domain: "poppy-receiver.roundtrip.workers.dev",
        isoDate: "2026-10-10",
        firstSeen: "10 October 2026",
        href: "/audit/poppy-receiver.roundtrip.workers.dev",
        declared: { kind: "not_recorded" },
        wayKeys: [],
      },
    ]);
  });

  it("puts the newest first by the date first seen, whatever order Ora sent", () => {
    const sites: Site[] = [
      // Ora sends the list by last_seen: this one was seen again most recently.
      { ...site("old.test", null, "2026-10-02T00:00:00Z"), last_seen: "2026-12-01T00:00:00Z" },
      site("new.test", null, "2026-10-05T00:00:00Z"),
      site("middle.test", null, "2026-10-04T12:00:00Z"),
    ];
    expect(buildSiteRows(sites).map((row) => row.domain)).toEqual(["new.test", "middle.test", "old.test"]);
  });

  it("orders the time, not only the day, and breaks ties by domain", () => {
    const sites: Site[] = [
      site("b.test", null, "2026-10-05T08:00:00Z"),
      site("c.test", null, "2026-10-05T09:00:00Z"),
      site("a.test", null, "2026-10-05T08:00:00Z"),
    ];
    expect(buildSiteRows(sites).map((row) => row.domain)).toEqual(["c.test", "a.test", "b.test"]);
  });

  it("uses the UTC day, not the local one", () => {
    expect(formatFirstSeen("2026-10-31T23:59:59Z")).toEqual({ isoDate: "2026-10-31", text: "31 October 2026" });
  });

  it("leaves out a row whose date cannot be read", () => {
    const bad: Site = { domain: "x.test", first_seen: "soon", last_seen: "soon", declared: null };
    expect(buildSiteRows([bad])).toEqual([]);
  });

  it("flags a 0.x file in plain words, and says when a file gives no valid version", () => {
    // Same date, so the rows come back by domain: draft, none, unknown.
    const [draft, none, unknown] = buildSiteRows([
      site("draft.test", { protocol_version: "0.3", website: true }),
      site("unknown.test", { protocol_version: null }),
      site("none.test", {}),
    ]);
    expect(draft?.declared).toEqual({
      kind: "recorded",
      versionText: "Version 0.3",
      oldVersion: true,
      ways: [{ key: "website", label: "Website" }],
      webDisabledText: null,
      ucpText: null,
    });
    expect(unknown?.declared).toMatchObject({ versionText: t.noVersion, oldVersion: false });
    expect(none?.declared).toMatchObject({ versionText: "Version 1.0", oldVersion: false, ways: [] });
  });
});

describe("what a row says about browsing", () => {
  it("says a file that disables its website asks assistants not to browse, and lists no website", () => {
    const [disabled, none] = buildSiteRows([
      site("disabled.test", { website: true, web_disabled: true, openapi: true }),
      site("none.test", { website: false, mcp: true }),
    ]);
    expect(disabled?.declared).toMatchObject({
      webDisabledText: t.webDisabled,
      ways: [{ key: "openapi", label: "HTTP API (OpenAPI)" }],
    });
    // No web object says nothing about browsing: assistants may still browse as visitors.
    expect(none?.declared).toMatchObject({ webDisabledText: null, ways: [{ key: "mcp", label: "MCP" }] });
  });

  it("counts a company agent for either conversation protocol", () => {
    const rows = buildSiteRows([
      site("poppy.test", { conversation_protocols: ["poppy"] }),
      site("ucp.test", { conversation_protocols: ["ucp"] }),
    ]);
    expect(rows.map((row) => row.wayKeys)).toEqual([["company_agent"], ["company_agent"]]);
  });
});

describe("UCP Ask without the UCP extension", () => {
  it("is flagged on the row when the file lists UCP Ask but not the extension", () => {
    const [flagged, fine, poppy] = buildSiteRows([
      site("a.test", { conversation_protocols: ["poppy", "ucp"], extensions: ["operations"] }),
      site("b.test", { conversation_protocols: ["ucp"], extensions: ["ucp"] }),
      site("c.test", { conversation_protocols: ["poppy"], extensions: [] }),
    ]);
    expect(flagged?.declared).toMatchObject({ ucpText: t.ucpWithoutExtension });
    expect(fine?.declared).toMatchObject({ ucpText: null });
    expect(poppy?.declared).toMatchObject({ ucpText: null });
  });
});

describe("isDraftVersion", () => {
  it("is true for 0.x only", () => {
    expect(isDraftVersion("0.1")).toBe(true);
    expect(isDraftVersion("0.4")).toBe(true);
    expect(isDraftVersion("1.0")).toBe(false);
    expect(isDraftVersion("10.0")).toBe(false);
    expect(isDraftVersion(null)).toBe(false);
  });
});

describe("parseSitesFilter", () => {
  it("reads q as trimmed lowercase text and cap as one of the six ways in", () => {
    expect(parseSitesFilter({ q: "  Shop.Example ", cap: "mcp" })).toEqual({ q: "shop.example", cap: "mcp" });
    expect(parseSitesFilter({ cap: "browser_join" })).toEqual({ q: "", cap: "browser_join" });
  });

  it("reads no filter from nothing, an empty value or an unknown way in", () => {
    expect(parseSitesFilter({})).toEqual({ q: "", cap: null });
    expect(parseSitesFilter({ q: "", cap: "" })).toEqual({ q: "", cap: null });
    expect(parseSitesFilter({ cap: "extensions" })).toEqual({ q: "", cap: null });
    expect(parseSitesFilter({ cap: "MCP" })).toEqual({ q: "", cap: null });
    // The names before the protocol review are not read as the new ones.
    for (const old of ["http_api", "browsing", "tasks"]) expect(parseSitesFilter({ cap: old })).toEqual({ q: "", cap: null });
  });

  it("takes the first value of a repeated parameter", () => {
    expect(parseSitesFilter({ q: ["one", "two"], cap: ["task_coverage", "mcp"] })).toEqual({ q: "one", cap: "task_coverage" });
  });

  it("caps the search at the longest a domain can be", () => {
    expect(parseSitesFilter({ q: "a".repeat(400) }).q).toHaveLength(253);
  });
});

describe("filterSiteRows", () => {
  const rows = buildSiteRows([
    site("shop.example.com", { mcp: true, website: true, conversation_protocols: ["ucp"] }),
    site("bank.example.org", { openapi: true, task_coverage: true, website: true, web_disabled: true }),
    site("unknown.example.net", null),
  ]);
  const domains = (filter: Parameters<typeof filterSiteRows>[1]) => filterSiteRows(rows, filter).map((row) => row.domain);

  it("matches part of the domain", () => {
    expect(domains({ q: "example.org", cap: null })).toEqual(["bank.example.org"]);
    expect(domains({ q: "example", cap: null })).toEqual(["bank.example.org", "shop.example.com", "unknown.example.net"]);
    expect(domains({ q: "nothing-like-it", cap: null })).toEqual([]);
  });

  it("keeps the rows whose file lists the way in, never a row with nothing recorded", () => {
    expect(domains({ q: "", cap: "mcp" })).toEqual(["shop.example.com"]);
    expect(domains({ q: "", cap: "task_coverage" })).toEqual(["bank.example.org"]);
    expect(domains({ q: "", cap: "openapi" })).toEqual(["bank.example.org"]);
    expect(domains({ q: "", cap: "company_agent" })).toEqual(["shop.example.com"]);
    expect(domains({ q: "", cap: "browser_join" })).toEqual([]);
  });

  it("never counts a website the file disables as a way in", () => {
    expect(domains({ q: "", cap: "website" })).toEqual(["shop.example.com"]);
  });

  it("needs both when both are set", () => {
    expect(domains({ q: "shop", cap: "website" })).toEqual(["shop.example.com"]);
    expect(domains({ q: "shop", cap: "task_coverage" })).toEqual([]);
  });

  it("keeps everything with no filter", () => {
    expect(domains({ q: "", cap: null })).toHaveLength(3);
  });
});

describe("countText", () => {
  it("counts every site with no filter, and shown of total with one", () => {
    expect(countText(340, 340, false)).toBe("340 sites");
    expect(countText(1, 1, false)).toBe("1 site");
    expect(countText(12, 340, true)).toBe("12 of 340 sites");
    expect(countText(0, 340, true)).toBe("0 of 340 sites");
    expect(countText(1, 1, true)).toBe("1 of 1 site");
  });
});

describe("buildSitesView", () => {
  it("is unavailable for null, empty for no rows, a list otherwise", () => {
    expect(buildSitesView(null)).toEqual({ kind: "unavailable" });
    expect(buildSitesView([])).toEqual({ kind: "empty" });
    expect(buildSitesView(fixtureSites).kind).toBe("list");
  });

  it("filters the fixture list and counts it, in Ora's order", () => {
    const all = buildSitesView(fixtureSites);
    expect(all.kind === "list" && [all.countText, all.rows.length, all.total]).toEqual(["2 sites", 2, 2]);

    const mcp = buildSitesView(fixtureSites, { q: "", cap: "mcp" });
    expect(mcp.kind === "list" && mcp.rows.map((row) => row.domain)).toEqual(["opt-out.example.com"]);
    expect(mcp.kind === "list" && mcp.countText).toBe("1 of 2 sites");

    const none = buildSitesView(fixtureSites, { q: "no-such-site", cap: null });
    expect(none.kind === "list" && [none.rows, none.countText]).toEqual([[], "0 of 2 sites"]);
  });

  it("is still empty, not a filtered list, when Ora lists no site", () => {
    expect(buildSitesView([], { q: "x", cap: "mcp" })).toEqual({ kind: "empty" });
  });
});

describe("the sites page words", () => {
  it("names every way in, in plain words, and has no em dashes", () => {
    expect(t.ways).toEqual({
      mcp: "MCP",
      openapi: "HTTP API (OpenAPI)",
      company_agent: "Company agent",
      website: "Website",
      browser_join: "Browser join",
      task_coverage: "Task list",
    });
    expect(JSON.stringify(t)).not.toContain(String.fromCharCode(0x2014));
  });

  it("says the ways in are what the file declares, not that they work", () => {
    expect(t.declaredNote).toContain("not proof that it works");
    expect(t.notRecorded).toBe("Not recorded yet");
  });
});
