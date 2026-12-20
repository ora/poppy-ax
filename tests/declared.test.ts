import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseDeclared, parseSites, parseSummary } from "@/lib/ora/guards";

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(process.cwd(), "fixtures", name), "utf8")) as Record<string, unknown>;
}

/** A copy of `value` without `key`. */
function without(value: Record<string, unknown>, key: string): Record<string, unknown> {
  const copy = { ...value };
  delete copy[key];
  return copy;
}

/** The block ORA_API.md documents, as Ora sends it. */
const VALID = {
  protocol_version: "1.0",
  mcp: true,
  http_api: false,
  company_agent: true,
  browsing: true,
  browser_join: false,
  tasks: true,
  extensions: ["operations", "ucp"],
};

describe("parseDeclared", () => {
  it("keeps a valid block as it is", () => {
    expect(parseDeclared(VALID)).toEqual(VALID);
  });

  it("reads a missing or null block as null", () => {
    expect(parseDeclared(undefined)).toBeNull();
    expect(parseDeclared(null)).toBeNull();
  });

  it.each([
    ["a string", "yes"],
    ["an array", [VALID]],
    ["a way in that is not a real boolean", { ...VALID, mcp: "true" }],
    ["a way in sent as a number", { ...VALID, tasks: 1 }],
    ["a missing way in", without(VALID, "browsing")],
    ["a version that is not a string", { ...VALID, protocol_version: 1 }],
    ["extensions that are not a list", { ...VALID, extensions: "ucp" }],
    ["missing extensions", without(VALID, "extensions")],
  ])("reads %s as null", (_name, value) => {
    expect(parseDeclared(value)).toBeNull();
  });

  it.each(["1", "1.0.0", "v1.0", "1.0-draft", " 1.0", "1234.0", "", "0.x"])(
    "reads the version %j as null and keeps the rest",
    (version) => {
      expect(parseDeclared({ ...VALID, protocol_version: version })).toEqual({ ...VALID, protocol_version: null });
    },
  );

  it("keeps canonical versions, 0.x drafts included", () => {
    for (const version of ["0.1", "0.3", "1.0", "1.12", "999.999"]) {
      expect(parseDeclared({ ...VALID, protocol_version: version })?.protocol_version).toBe(version);
    }
    expect(parseDeclared({ ...VALID, protocol_version: null })?.protocol_version).toBeNull();
  });

  it("drops unknown extension names and anything that is not a name, then dedupes and sorts", () => {
    const parsed = parseDeclared({
      ...VALID,
      extensions: ["ucp", "example.com/gift-wrap", "operations", "ucp", 7, null, { name: "links" }, "<b>links</b>", "links"],
    });
    expect(parsed?.extensions).toEqual(["links", "operations", "ucp"]);
  });

  it("knows the six protocol extensions", () => {
    const all = ["operations", "mediated-sign-in", "links", "disclosures", "ucp", "browser-control"];
    expect(parseDeclared({ ...VALID, extensions: all })?.extensions).toEqual([
      "browser-control",
      "disclosures",
      "links",
      "mediated-sign-in",
      "operations",
      "ucp",
    ]);
  });

  it("counts a browser join only with browsing", () => {
    expect(parseDeclared({ ...VALID, browsing: false, browser_join: true })).toMatchObject({
      browsing: false,
      browser_join: false,
    });
    expect(parseDeclared({ ...VALID, browsing: true, browser_join: true })?.browser_join).toBe(true);
  });

  it("drops fields the contract does not list", () => {
    expect(parseDeclared({ ...VALID, payments: true, note: "<script>" })).toEqual(VALID);
  });
});

describe("declared on the summary", () => {
  const body = fixture("summary-owner-opt-out.json");

  it("parses the fixture's block", () => {
    expect(parseSummary(body)?.declared).toEqual({
      protocol_version: "1.0",
      mcp: true,
      http_api: true,
      company_agent: true,
      browsing: true,
      browser_join: true,
      tasks: false,
      extensions: ["mediated-sign-in"],
    });
  });

  it("is null when Ora leaves it out, as an older Ora does", () => {
    const summary = parseSummary(without(body, "declared"));
    expect(summary).not.toBeNull();
    expect(summary?.declared).toBeNull();
  });

  it("is null when it is malformed, and the rest of the summary still parses", () => {
    const summary = parseSummary({ ...body, declared: { ...VALID, mcp: "yes" } });
    expect(summary?.domain).toBe("opt-out.example.com");
    expect(summary?.rows).toHaveLength(50);
    expect(summary?.declared).toBeNull();
  });
});

describe("declared on the sites list", () => {
  it("parses each entry's block, null where the fixture has none", () => {
    const sites = parseSites(fixture("sites.json"));
    expect(sites?.map((site) => [site.domain, site.declared === null])).toEqual([
      ["opt-out.example.com", false],
      ["poppy-receiver.roundtrip.workers.dev", true],
    ]);
  });

  it("never drops an entry or the list for a missing or malformed block", () => {
    const entry = { domain: "example.com", first_seen: "2026-10-10T00:00:00Z", last_seen: "2026-10-10T00:00:00Z" };
    const sites = parseSites({
      sites: [entry, { ...entry, domain: "example.org", declared: "mcp" }, { ...entry, domain: "example.net", declared: VALID }],
    });
    expect(sites?.map((site) => [site.domain, site.declared])).toEqual([
      ["example.com", null],
      ["example.org", null],
      ["example.net", VALID],
    ]);
  });
});
