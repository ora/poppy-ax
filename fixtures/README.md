# Fixtures

Real responses from Ora's public API, recorded so poppy.ax can run with `ORA_FIXTURES=1`: tests, previews and offline work, with no service token. [ORA_API.md](../ORA_API.md) describes every field.

## How they were captured

On 10 October 2026 (UTC) we ran a local Ora instance and called its public API with a partner key, exactly as poppy.ax does in production. On 11 October, after Ora changed its catalog, sites list and notes, we captured `catalog.json`, `sites.json`, `summary-not-set-up.json` and `summary-demo-receiver.json` again from the stored scans (the demo receiver's had been rescanned at 23:51 UTC). On 19 October, after Ora moved its checks to Personal Agent Protocol Draft 0.2, we captured `catalog.json` again from a local Ora (`GET /pap/catalog.json`); the summaries still carry the profile of the scans they were recorded from. On 10 November 2026 we captured `catalog.json` from production `GET https://ora.ai/pap/catalog.json`, after Ora #1617 deployed (profile `pap-0.3@2026-11-09`, 111 rows). On 12 November 2026 we compared it with production again, byte for byte after parsing: unchanged, though Version 0.4 of the spec had been published on 10 November. Later that day, after Ora moved its checks to the published Draft 0.4, we captured `catalog.json` again from production (profile `pap-0.4@2026-11-12`, 112 rows, with the new T0-34). The same day, after Ora moved its checks to Draft 1.0, we captured it again from production (profile `pap-1.0@2026-11-12`, 112 rows; 44 rows now link `/docs/1.0/`). On 13 November 2026, after Ora graded the Draft 1.0 fixes of that day (eralabs-ai/ora#1692), we captured it again from production (profile `pap-1.0@2026-11-13`, 112 rows; only the `pass_when` of T0-05, T0-11, T0-15, T0-22 and T0-34 changed). On 15 November 2026, after Ora marked Personal Agent Protocol 1.0 published (eralabs-ai/ora#1721; 1.0 was published and frozen on 14 November), we generated `catalog.json` from that change's code (`GET /pap/catalog.json` on a local Ora) and compared it with production once it deployed (profile still `pap-1.0@2026-11-13`, 112 rows; only `draft`, now `false`, and the `pass_when` of T0-04 changed). Later on 15 November 2026, after Ora graded 1.0 requirements it had not checked before (eralabs-ai/ora#1723), we captured it again from production (profile `pap-1.0@2026-11-15`, 117 rows: the new T0-35, T0-36, T0-37, T1-17 and T1-18, and changed text in T0-18, T0-23, T0-28, T1-14 and X-04). Later the same day, after Ora graded Pushed Authorization Requests and stopped failing a tasks block with no endpoint (eralabs-ai/ora#1728), we captured it again from production (profile still `pap-1.0@2026-11-15`, 118 rows: the new T0-38, and changed text in T0-08 and T0-37). Later still, after Ora stopped failing 0.2 and 0.3 feedback and 0.3 excluded_tasks blocks with no address (eralabs-ai/ora#1729), we captured it again from production (profile still `pap-1.0@2026-11-15`, 118 rows; only the `pass_when` of T0-08 changed). On 21 November 2026, after Ora graded the UCP extension's MUSTs and stopped calling the published 1.0 "Draft 1.0" (eralabs-ai/ora#1781), we captured it again from production and compared it with the catalog generated from that change's code: identical (profile still `pap-1.0@2026-11-15`, 120 rows: the new T0-39 and T0-40, and the `pass_when` of T0-04, T0-05, T0-11, T0-15, T0-22, T0-34 and T0-38 changed). On 21 November 2026, after Ora graded every poppy.json by PAP 1.0 and retired the planned and draft-only rows (eralabs-ai/ora#1813, #1814, #1815), we captured `catalog.json` again from production and compared it with the catalog a local Ora generated from the same code: identical (profile `pap-1.0@2026-11-21`, 50 rows: 40 in Tier 0 and 10 in Tier 1). The same day we captured `summary-demo-receiver.json`, `summary-failing-p0.json`, `summary-timeout.json` and `summary-owner-opt-out.json` again from a local Ora's stored scans, read through the public API with a partner key (profile `pap-1.0@2026-11-21`): the demo receiver, rescanned without active probes, now reads `problems`, because its file declares "0.1" (T0-04) and it stops at T0-07, and it carries no Tier 1 probe result (`probed_at` is null and every Tier 1 row is `not_tested`); `summary-not-set-up.json` and `summary-unreachable.json` still carry the profile of the scans they were recorded from.

- `example.com`, `poppy-receiver.roundtrip.workers.dev` and `example.org` were scanned live through the scan stream.
- The four test sites (failing P0, timeout, unreachable, owner opt-out) cannot be scanned live, so Ora stored scans for them that it had built from recorded responses. We then read their summaries through the same public API.

Each file is the response body as Ora returned it, pretty-printed. We changed only the test-site names below, and added the `declared` field described next. No other value was edited, and no local URL was left in.

## The `declared` field

On 20 December 2026 we added `declared` (see [ORA_API.md](../ORA_API.md#what-a-file-declares)) to every summary and to `sites.json` by hand, ahead of Ora's change that adds it, because no fixture was captured with it. We filled it in only where the recorded rows show what the file declares, and wrote `null` everywhere else rather than guess:

- `summary-owner-opt-out.json`: read from its rows. T0-04 notes `protocol_version 1.0`; T0-17 and T0-18 note an OpenAPI entry and an MCP entry at `/mcp`, and T0-08 notes every URL is https (`openapi` and `mcp`); T0-15 notes one agent protocol, T1-03 targets its Poppy conversation events endpoint and T0-39 notes no `ucp` entry (`conversation_protocols` is `["poppy"]`); T0-06 lists `web` and T0-24 notes that `web.disabled` is not set (`website` true, `web_disabled` false); T1-07 and T1-15 target `/poppy/browser-session` (`browser_join`); T0-37 notes no tasks block (`task_coverage` is false); T0-19 notes `extensions: mediated-sign-in` and T0-14 its well formed version 1.
- `summary-failing-p0.json` and `summary-timeout.json`: `null`. Their rows do not show whether the file lists a browser join or what its agent protocol is.
- `summary-demo-receiver.json`: `null`. Its rows show the version (`"0.1"`) and the interfaces, but not which APIs or agent protocols the file lists.
- `summary-not-set-up.json` and `summary-unreachable.json`: `null`, as Ora answers when it found no usable `poppy.json`.
- `sites.json`: the demo receiver's entry is `null`. We also added an entry for `opt-out.example.com`, with the block above and its summary's `last_run` as both dates, so the page shows a row with a declared block. It is fixture data only: Ora never lists test domains.

## Domain names

The four test sites were stored under reserved test names, which must never appear on poppy.ax. In every file (domain, `report_url`, notes) they are renamed:

| Fixture | Domain in the files |
| --- | --- |
| `summary-failing-p0.json` | `failing-p0.example.com` |
| `summary-timeout.json` | `timeout.example.com` |
| `summary-unreachable.json` | `unreachable.example.com` |
| `summary-owner-opt-out.json` | `opt-out.example.com` |

These names are made up; Ora never scanned them. `example.com` in `summary-not-set-up.json` and `example.org` in `scan-in-progress.sse` are real scans of those domains.

## Files

| File | Request | What it shows |
| --- | --- | --- |
| `summary-not-set-up.json` | `GET /api/pap/v1/summary?domain=example.com` | Verdict `not_set_up`: no `poppy.json`. T0-01's note gives the reason (`No poppy.json: HTTP 404`). |
| `summary-demo-receiver.json` | `GET /api/pap/v1/summary?domain=poppy-receiver.roundtrip.workers.dev` | Verdict `problems` for the public demo receiver: T0-04 (P0) fails, since its file declares `"0.1"`, and T0-07 (P0) fails, since `auth.issuer` needs an issuer and the domain's protected resource metadata answers 404. An agent stops there, so the later Tier 0 rows are `na` and every Tier 1 row is `not_tested`, each with the note `poppy.json fails T0-07 (see pap-discovery)`. No Tier 1 probe result: `probed_at` is null. |
| `summary-failing-p0.json` | summary for `failing-p0.example.com` | Verdict `problems`: T0-11 (P0) fails, and T0-34 (P2) fails as a warning. No probe round yet, so every Tier 1 row is `not_tested`. |
| `summary-timeout.json` | summary for `timeout.example.com` | Verdict `working` with the issuer-metadata rows (T0-09 to T0-12, T0-22, T0-26, T0-28, T0-34 to T0-36, T0-38, ADV-PKCE) `not_tested`, reason `timeout`. |
| `summary-unreachable.json` | summary for `unreachable.example.com` | Verdict `unreachable`: `poppy.json` never answered, so every Tier 0 and Tier 1 row is `not_tested`, reason `timeout`. |
| `summary-owner-opt-out.json` | summary for `opt-out.example.com` | Verdict `working`; the owner turned active probes off, so T1-01, T1-03, T1-05, T1-07, T1-15 and T1-16 are `not_tested`, reason `owner_opt_out`. T0-34 (P2) fails as a warning. The only summary with a `declared` block. |
| `sites.json` | `GET /api/pap/v1/sites` | The sites list at capture time: one site, with `declared` null. Test domains are never listed: the first entry, `opt-out.example.com`, was added by hand (see above). |
| `catalog.json` | `GET /pap/catalog.json` | The full check catalog: 50 rows (40 in Tier 0, 10 in Tier 1, none in the planned tiers), with `spec_version`, `draft`, `tier1_policy` and a `pass_when` on every row. |
| `scan-in-progress.sse` | `GET /api/scan/stream?domain=example.org&activeProbes=1` | The first 131 frames of a live scan, up to the tenth `check_complete`. The stream had 279 frames and ended with `scan_complete`. |
| `errors/not-scanned.json` | summary for a domain Ora has not scanned | 404 |
| `errors/invalid-domain.json` | summary with `domain=not_a_domain` (also a missing or empty `domain`) | 400 |
| `errors/has-path.json` | summary with `domain=example.com/path` | 400 |
| `errors/has-port.json` | summary with `domain=example.com:8443` | 400 |
| `errors/ip-address.json` | summary with `domain=127.0.0.1` | 400 |
| `errors/unauthorized.json` | summary with no `Authorization` header | 401 |
| `errors/wrong-scope.json` | summary with a valid key that lacks PAP read access | 401, same body as a missing key |

ORA_API.md lists one more 400 code that has no file here.

## Frozen in time

These are snapshots. `last_run`, `probed_at`, `first_seen` and the stream timestamps are the times of the capture, and the results are what each site served that day. The live API will return newer times and may return different outcomes, and the demo receiver can change at any time. Do not write tests that compare these times with the current date. When Ora's API changes, capture fresh files the same way and update both this folder and ORA_API.md.
