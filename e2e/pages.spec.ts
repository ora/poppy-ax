import { expect, test } from "@playwright/test";
import { asNewVisitor, checkProgressSeen, recordCheckProgress, verdictOf } from "./helpers";

// Fixture mode: every answer comes from fixtures/ (see fixtures/README.md).

test.describe("home", () => {
  test("renders the promise and the domain box goes to the result page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Let your customers' AI assistants in, on your terms.");
    await expect(page.getByText("Based on Poppy version 1.0 (read 2026-11-15)").first()).toBeVisible();

    await page.getByLabel("Is a site ready for Poppy?").fill("https://www.Example.com/");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page).toHaveURL(/\/audit\/example\.com$/);
    await expect(verdictOf(page)).toHaveText("Not yet");
  });

  test("the domain box says why it can't check an address", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel("Is a site ready for Poppy?");
    await box.fill("localhost");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(".domain-form__message")).not.toBeEmpty();
    await expect(box).toBeFocused();
  });

  test("Check a site focuses the domain box", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Check a site" }).click();
    await expect(page.getByLabel("Is a site ready for Poppy?")).toBeFocused();
  });

  test("Check a site from another page lands in the domain box", async ({ page }) => {
    await page.goto("/setup");
    await page.getByRole("link", { name: "Check a site" }).click();
    await expect(page).toHaveURL(/\/#check$/);
    await expect(page.getByLabel("Is a site ready for Poppy?")).toBeFocused();
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the home form still reaches the result page", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Is a site ready for Poppy?").fill("Example.com");
    await page.getByLabel("Is a site ready for Poppy?").press("Enter");
    await expect(page).toHaveURL(/\/audit\/example\.com$/);
    await expect(verdictOf(page)).toHaveText("Not yet");
  });

  test("the /sites filter works as a plain form", async ({ page }) => {
    await page.goto("/sites");
    await page.getByLabel("Its file lists", { exact: true }).selectOption("mcp");
    await page.getByRole("button", { name: "Filter", exact: true }).click();
    await expect(page).toHaveURL(/\/sites\?q=&cap=mcp$/);
    await expect(page.locator(".sites__count")).toContainText("1 of 2 sites");
    await expect(page.locator(".sites__list .sites__domain")).toHaveText(["opt-out.example.com"]);
    await expect(page.getByLabel("Its file lists", { exact: true })).toHaveValue("mcp");

    await page.getByLabel("Domain contains").fill("Roundtrip");
    await page.getByLabel("Its file lists", { exact: true }).selectOption("");
    await page.getByLabel("Domain contains").press("Enter");
    await expect(page.locator(".sites__list .sites__domain")).toHaveText(["poppy-receiver.roundtrip.workers.dev"]);
    await expect(page.getByLabel("Domain contains")).toHaveValue("roundtrip");

    await page.goto("/sites?q=no-such-site");
    await expect(page.locator(".sites__count")).toContainText("0 of 2 sites");
    await expect(page.getByText("No site in the list matches.")).toBeVisible();
    await page.getByRole("link", { name: "Show every site" }).click();
    await expect(page).toHaveURL(/\/sites$/);
    await expect(page.locator(".sites__count")).toHaveText("2 sites");
  });

  test("a refused address comes back home with its message", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Is a site ready for Poppy?").fill("127.0.0.1");
    await page.getByLabel("Is a site ready for Poppy?").press("Enter");
    await expect(page).toHaveURL(/\/\?error=[a-z_]+#domain-error-/);
    await expect(page.locator(".domain-form__fallback:target")).toBeVisible();
  });
});

test.describe("a check", () => {
  test("of a domain with no result shows progress, then says the result isn't saved", async ({ page }) => {
    await asNewVisitor(page);
    await recordCheckProgress(page);
    const domain = "never-checked.example.net";
    const streamed = page.waitForResponse((response) => response.url().endsWith(`/api/check/${domain}`));
    await page.goto(`/audit/${domain}`);
    await expect(page.locator("h1")).toHaveText(domain);
    await expect(page.getByText("We haven't checked this site yet.")).toBeVisible();

    const response = await streamed;
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain('"type":"check_start"');
    expect(body).toContain('"type":"check_saving"');
    // Fixture mode has no saved result for this domain, so the check ends without one.
    expect(body).toContain('"type":"check_result","state":"stale"');

    await expect(page.locator(".check__status")).toHaveText(
      "The check finished, but its result isn't saved yet. Try again in a minute.",
    );
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    const seen = await checkProgressSeen(page);
    expect(seen.progressBar).toBe(true);
    expect(seen.statuses.some((text) => text.startsWith(`Starting the check of ${domain}`) || text === `Checking ${domain}.`)).toBe(
      true,
    );
  });

  test("POST from another site is refused", async ({ request }) => {
    const response = await request.post("/api/check/example.com", {
      headers: { origin: "https://attacker.example.net", "sec-fetch-site": "cross-site" },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });

  test("GET does not start a check", async ({ request }) => {
    const response = await request.get("/api/check/example.com");
    expect(response.status()).toBe(405);
  });
});

test.describe("result pages", () => {
  test("example.com: not set up, with an invitation into the setup guide", async ({ page }) => {
    await page.goto("/audit/example.com");
    await expect(verdictOf(page)).toHaveText("Not yet");
    await expect(verdictOf(page)).toHaveAttribute("data-state", "not_yet");
    const invitation = page.locator(".audit__invitation");
    await expect(invitation).toHaveText("Is this your site? example.com doesn't publish a Poppy file yet. Here's what it takes.");
    await expect(page.locator(".audit__passing")).toHaveCount(0);
    await invitation.getByRole("link", { name: "Here's what it takes" }).click();
    await expect(page).toHaveURL(/\/setup$/);
  });

  test("the demo receiver: partly ready, the version row first, browser rows didn't apply", async ({ page }) => {
    await page.goto("/audit/poppy-receiver.roundtrip.workers.dev");
    await expect(verdictOf(page)).toHaveText("Partly ready");
    await expect(verdictOf(page)).toHaveAttribute("data-state", "partly");
    const facts = page.getByRole("definition");
    await expect(page.getByRole("term").nth(0)).toHaveText("Public file");
    await expect(facts.nth(0)).toHaveText("7 passed, 2 failed, 31 didn't apply");
    await expect(page.getByRole("term").nth(1)).toHaveText("Safety checks");
    await expect(facts.nth(1)).toHaveText("10 not measured");
    // The check list version is folded away until asked for.
    const profile = page.getByText("pap-1.0@2026-11-21");
    await expect(profile).toBeHidden();
    await page.locator(".technical summary").first().click();
    await expect(profile).toBeVisible();
    // The recorded file declares 0.1, so T0-04 fails first, then T0-07, where the other checks stop.
    const fixes = page.locator(".fix-list > li");
    await expect(fixes).toHaveCount(2);
    await expect(fixes.nth(0).getByRole("heading")).toContainText("Version a 1.0 agent can use");
    await expect(fixes.nth(1).getByRole("heading")).toContainText("Issuer identified");
    // T1-07 (the browser endpoint) is not counted as a failure.
    await expect(page.locator(".fix-list").getByText("Browser endpoint rejects a junk join")).toHaveCount(0);
    // Not a passing result, so no line to Ora's audit, and nothing unmeasured to list.
    await expect(page.locator(".audit__passing")).toHaveCount(0);
    await expect(page.locator("#not-checked")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "See every check in the full report" })).toHaveAttribute(
      "href",
      /^https:\/\/ora\.ai\/pap\/poppy-receiver\.roundtrip\.workers\.dev/,
    );
    await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
  });

  test("failing P0: partly ready, T0-11 first with its setup step", async ({ page }) => {
    await page.goto("/audit/failing-p0.example.com");
    await expect(verdictOf(page)).toHaveText("Partly ready");
    await expect(verdictOf(page)).toHaveAttribute("data-state", "partly");
    const first = page.locator(".fix-list > li").first();
    await expect(first.locator(".tag")).toHaveText("Must fix");
    await expect(first.locator(".tag")).toHaveAttribute("data-severity", "P0");
    // What the checker saw is technical: closed until asked for.
    const note = first.getByText("protected_resources does not include https://failing-p0.example.com (it lists");
    await expect(note).toBeHidden();
    await first.getByText("Technical details").click();
    await expect(note).toBeVisible();
    await expect(first.getByRole("heading")).toContainText("Domain binding");
    await expect(first).toContainText("protected_resources in the issuer's OAuth metadata does not list");
    const fix = first.getByRole("link", { name: "How to fix it" });
    await expect(fix).toHaveAttribute("href", "/setup#level-1-name-your-sign-in-server");
    await fix.click();
    await expect(page).toHaveURL(/\/setup#level-1-name-your-sign-in-server$/);
    await expect(page.locator("#level-1-name-your-sign-in-server")).toBeVisible();
  });

  test("timeout: no problems found, and the unmeasured rows are named", async ({ page }) => {
    await page.goto("/audit/timeout.example.com");
    await expect(verdictOf(page)).toHaveText("Ready");
    const unmeasured = page.locator(".unmeasured");
    await expect(unmeasured.getByRole("heading", { name: "Not measured on this run" })).toBeVisible();
    await expect(unmeasured.locator(".unmeasured__list > li")).not.toHaveCount(0);
    await expect(unmeasured).toContainText("Domain binding");
    await expect(unmeasured).toContainText("Why: the site took too long to answer.");
    await expect(page.locator(".audit__passing")).toHaveCount(0);
  });

  test("unreachable: couldn't check", async ({ page }) => {
    await page.goto("/audit/unreachable.example.com");
    await expect(verdictOf(page)).toHaveText("Couldn't check");
    await expect(verdictOf(page)).toHaveAttribute("data-state", "couldnt_check");
    await expect(
      page.getByText("First make sure unreachable.example.com/.well-known/poppy.json answers over HTTPS. Then check again."),
    ).toBeVisible();
  });

  test("owner opt-out: the probes the owner turned off are named", async ({ page }) => {
    await page.goto("/audit/opt-out.example.com");
    await expect(verdictOf(page)).toHaveText("Ready");
    await expect(page.locator(".unmeasured")).toContainText("Why: the owner turned off active checks.");
  });

  test("owner opt-out: what its file declares comes before what to fix", async ({ page }) => {
    await page.goto("/audit/opt-out.example.com");
    const offers = page.locator("section[aria-labelledby='offers']");
    await expect(offers.getByRole("heading", { name: "What does it offer assistants?" })).toBeVisible();
    await expect(offers).toContainText("the checks below say whether it does");
    await expect(offers).toContainText("Its file declares Poppy version 1.0.");
    const items = offers.locator(".offers__label");
    await expect(items).toHaveText([
      "MCP server",
      "HTTP API (OpenAPI)",
      "Company agent",
      "Website",
      "Browser join",
      "Extensions",
    ]);
    await expect(offers.getByRole("link", { name: "spec 8" })).toHaveAttribute(
      "href",
      "https://personalagentprotocol.org/docs/1.0/spec#conversations",
    );
    const before = await page.evaluate(() => {
      const offersTitle = document.getElementById("offers");
      const fixTitle = document.getElementById("fix-first");
      return offersTitle && fixTitle ? offersTitle.compareDocumentPosition(fixTitle) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
    });
    expect(before).toBeTruthy();
  });

  test("what a file offers is left out when nothing is recorded or no file was found", async ({ page }) => {
    for (const domain of ["poppy-receiver.roundtrip.workers.dev", "failing-p0.example.com", "example.com", "unreachable.example.com"]) {
      await page.goto(`/audit/${domain}`);
      await expect(page.getByRole("heading", { name: "What does it offer assistants?" }), domain).toHaveCount(0);
    }
  });

  test("what wasn't checked is left out when this run measured every must-fix and should-fix check", async ({ page }) => {
    for (const domain of ["poppy-receiver.roundtrip.workers.dev", "failing-p0.example.com", "example.com"]) {
      await page.goto(`/audit/${domain}`);
      await expect(page.getByRole("heading", { name: "What wasn't checked?" }), domain).toHaveCount(0);
    }
  });

  test("no result page shows a tier or severity code", async ({ page }) => {
    for (const domain of [
      "example.com",
      "poppy-receiver.roundtrip.workers.dev",
      "failing-p0.example.com",
      "timeout.example.com",
      "unreachable.example.com",
      "opt-out.example.com",
    ]) {
      await page.goto(`/audit/${domain}`);
      // Open every folded section, so the check covers what a reader can reach.
      for (const summary of await page.locator("main details > summary").all()) await summary.click();
      const text = await page.locator("main").innerText();
      expect(text, domain).not.toMatch(/\b(Tier|P[0-3])\b/);
    }
  });

  test("an address that isn't a domain gets its reason and the box", async ({ page }) => {
    const response = await page.goto("/audit/localhost");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can't check that");
    await expect(page.getByLabel("Is a site ready for Poppy?")).toBeVisible();
    await expect(page.locator(".domain-form__message")).not.toBeEmpty();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("a mixed-case www address redirects to its one spelling", async ({ page }) => {
    await page.goto("/audit/WWW.Example.com");
    await expect(page).toHaveURL(/\/audit\/example\.com$/);
  });
});

test.describe("keyboard", () => {
  test("the skip link is the first stop and moves focus to the main content", async ({ page }) => {
    await page.goto("/setup");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main")).toBeFocused();
  });

  test("the domain box takes a domain from the keyboard alone", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel("Is a site ready for Poppy?");
    while (!(await box.evaluate((element) => element === document.activeElement))) {
      await page.keyboard.press("Tab");
    }
    await page.keyboard.type("example.com");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/audit\/example\.com$/);
  });

  test("a focused link below the fold is scrolled into view", async ({ page }) => {
    await page.goto("/audit/failing-p0.example.com");
    const fix = page.getByRole("link", { name: "How to fix it" }).first();
    for (let stops = 0; stops < 20 && !(await fix.evaluate((element) => element === document.activeElement)); stops += 1) {
      await page.keyboard.press("Tab");
    }
    await expect(fix).toBeFocused();
    await expect(fix).toBeInViewport();
  });

  test("Try again starts a new check from the keyboard", async ({ page }) => {
    await asNewVisitor(page);
    await page.goto("/audit/never-checked.example.net");
    const again = page.getByRole("button", { name: "Try again" });
    await again.focus();
    const rerun = page.waitForResponse((response) => response.url().endsWith("/api/check/never-checked.example.net"));
    await page.keyboard.press("Enter");
    expect((await rerun).status()).toBe(200);
  });
});

test.describe("setup and sites", () => {
  test("/setup has four levels, then the managed box", async ({ page }) => {
    await page.goto("/setup");
    // What you'll need comes first, before level 1.
    const needs = page.getByRole("heading", { name: "What you'll need" });
    await expect(needs).toBeVisible();
    const needsFirst = await page.evaluate(() => {
      const list = document.querySelector(".needs");
      const first = document.querySelector('section.level[data-level="1"]');
      return list && first ? list.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
    });
    expect(needsFirst).toBeTruthy();
    const levels = page.locator("section.level");
    await expect(levels).toHaveCount(4);
    for (const n of [1, 2, 3, 4]) {
      await expect(page.locator(`section.level[data-level="${n}"] h2`)).toBeVisible();
    }
    const box = page.locator(".hosted-note");
    await expect(box).toContainText("Rather not run a sign-in server yourself?");
    await expect(box.getByRole("link")).toHaveAttribute("href", "https://ora.ai/pap/managed");
    // The box comes after level 4.
    const order = await page.evaluate(() => {
      const last = document.querySelector('section.level[data-level="4"]');
      const note = document.querySelector(".hosted-note");
      return last && note ? last.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
    });
    expect(order).toBeTruthy();
  });

  test("/sites lists the recorded site with a link to its result", async ({ page }) => {
    await page.goto("/sites");
    const row = page.locator(".sites__row", { hasText: "poppy-receiver.roundtrip.workers.dev" });
    await expect(row).toBeVisible();
    await expect(row.getByRole("link")).toHaveAttribute("href", "/audit/poppy-receiver.roundtrip.workers.dev");
    await expect(page.locator(".sites__order")).toHaveText("Newest first, by the date each site was first seen.");
    await expect(page.getByRole("link", { name: "ARC" })).toHaveAttribute("href", "https://www.arcreport.ai/protocols/pap");
  });

  test("/sites shows what each file declares, or that nothing is recorded yet", async ({ page }) => {
    await page.goto("/sites");
    await expect(page.locator(".sites__count")).toHaveText("2 sites");
    const rows = page.locator(".sites__list > li");
    await expect(rows.locator(".sites__domain")).toHaveText(["opt-out.example.com", "poppy-receiver.roundtrip.workers.dev"]);
    const declared = rows.nth(0);
    await expect(declared.locator(".sites__version")).toHaveText("Version 1.0");
    await expect(declared.getByRole("list", { name: "What its file lists" }).getByRole("listitem")).toHaveText([
      "MCP",
      "HTTP API (OpenAPI)",
      "Company agent",
      "Website",
      "Browser join",
    ]);
    await expect(rows.nth(1)).toContainText("Not recorded yet");
    await expect(page.getByText("That is what the file declares, not proof that it works.")).toBeVisible();
  });

  test("/learn explains Poppy, with the alias line and a way to set it up", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "What is Poppy?" }).click();
    await expect(page).toHaveURL(/\/learn$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What is Poppy?");
    await expect(page.locator("h2#where-it-stands")).toBeVisible();
    await expect(page.getByText("Some news coverage calls it PAP.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Set it up on your site" })).toHaveAttribute("href", "/setup");
  });

  test("Sites is in the footer", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name: "Sites", exact: true }).click();
    await expect(page).toHaveURL(/\/sites$/);
  });

  test("every page carries the independent label, the draft line and Report an error", async ({ page }) => {
    for (const path of ["/", "/learn", "/setup", "/sites", "/audit/example.com"]) {
      await page.goto(path);
      await expect(page.getByText("An independent guide by Ora.").first(), path).toBeVisible();
      await expect(page.getByText("Based on Poppy version 1.0 (read 2026-11-15)").first(), path).toBeVisible();
      await expect(page.getByRole("link", { name: /Report an error/ }).first(), path).toBeVisible();
    }
  });
});
