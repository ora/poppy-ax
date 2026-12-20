import { ResultViewed } from "@/components/analytics/result-viewed";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { CheckProgress, type CheckProgressCopy } from "@/components/audit/check-progress";
import { AUDIT_TITLE_ID } from "@/lib/check-progress";
import { DomainForm } from "@/components/home/domain-form";
import { homeContent } from "@/lib/home";
import { auditContent, type ResultView } from "@/lib/audit";
import type { Severity } from "@/lib/ora/types";
import { fill, waitText } from "@/lib/template";

const t = auditContent;

/** Only the words the client component needs, so the rest of content/audit.json stays on the server. */
const progressCopy: CheckProgressCopy = { ...t.progress, button: t.checkAgain.button };

/** A severity in plain words: "Must fix" for P0. The code stays on the tag for styling. */
function SeverityTag({ severity }: { severity: Severity }) {
  return (
    <span className="tag" data-severity={severity}>
      {t.verdict.severity[severity]}
    </span>
  );
}

/** What the scanned site answered, folded away: it is for whoever fixes the site. */
function CheckerNote({ note }: { note: string }) {
  return (
    <details className="technical">
      <summary>{t.verdict.technical}</summary>
      <p className="fix__note">
        <span className="fix__note-label">{t.fixFirst.saw}</span> {note}
      </p>
    </details>
  );
}

/** The question the page answers first, above the domain. */
function Question() {
  return <p className="audit__question">{t.verdict.question}</p>;
}

/**
 * The page heading: the domain, then the one line answer. `plain` drops the
 * verdict styling, for a line that is not a verdict on the site.
 */
export function AuditHeading({
  domain,
  verdict,
  kind,
  state,
  plain = false,
}: {
  domain: string;
  verdict?: string;
  kind?: string;
  state?: string;
  plain?: boolean;
}) {
  return (
    <header className="audit__head">
      <Question />
      {/* Focus lands here when a new result arrives, so it is read out. */}
      <h1 id={AUDIT_TITLE_ID} className="audit__title" tabIndex={-1}>
        <span className="audit__domain">{domain}</span>
        {verdict && (
          <>
            <span className="visually-hidden">: </span>
            {plain ? (
              <span className="audit__status">{verdict}</span>
            ) : (
              // The state's icon is drawn in CSS, so the text stays the one word.
              <span className="audit__verdict" data-kind={kind} data-state={state}>
                {verdict}
              </span>
            )}
          </>
        )}
      </h1>
    </header>
  );
}

function Facts({ view }: { view: ResultView }) {
  return (
    <dl className="audit__facts" aria-label={t.verdict.factsLabel}>
      {view.tiers.map((tier) => (
        <div key={tier.key}>
          <dt>{tier.label}</dt>
          <dd>{tier.text}</dd>
        </div>
      ))}
      <div>
        <dt>{t.verdict.lastRun}</dt>
        <dd>
          <time dateTime={view.lastRun.iso} title={view.lastRun.absolute}>
            {view.lastRun.relative}
          </time>
          <span className="audit__help"> ({view.lastRun.absolute})</span>
        </dd>
      </div>
    </dl>
  );
}

/** The check list version, for whoever compares runs. Folded away. */
function ProfileDetails({ view }: { view: ResultView }) {
  return (
    <details className="technical">
      <summary>{t.verdict.technical}</summary>
      <p>
        {t.verdict.profile}: <code>{view.profile}</code>
        <span className="audit__help"> ({t.verdict.profileHelp})</span>
      </p>
    </details>
  );
}

/**
 * What the domain's poppy.json says it offers. Declarations, not checks: the
 * sections below say whether they work. Nothing at all when there is no file
 * to describe.
 */
export function Offers({ view }: { view: ResultView }) {
  const offers = view.offers;
  if (!offers) return null;
  const s = t.offers;
  return (
    <section className="audit__section" aria-labelledby="offers">
      <h2 id="offers" className="audit__section-title">
        {s.question}
      </h2>
      <p className="audit__intro">{s.intro}</p>
      <p className="offers__version" data-old={offers.oldVersion ? "true" : undefined}>
        {offers.versionText} (<a href={offers.versionSpecUrl}>{offers.versionSpecText}</a>)
      </p>
      {offers.noneText && <p className="audit__plain">{offers.noneText}</p>}
      {offers.items.length > 0 && (
        <ul className="offers" role="list" aria-label={s.listLabel}>
          {offers.items.map((item) => (
            <li key={item.key} className="offers__item">
              <p className="offers__label">{item.label}</p>
              <p className="offers__text">
                {item.text} (<a href={item.specUrl}>{item.specText}</a>)
              </p>
              {item.warning && (
                <p className="offers__warning">
                  {item.warning.text} (<a href={item.warning.specUrl}>{item.warning.specText}</a>)
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FixFirst({ view }: { view: ResultView }) {
  const s = t.fixFirst;
  const invitation = t.verdict.invitation;
  return (
    <section className="audit__section" aria-labelledby="fix-first">
      <h2 id="fix-first" className="audit__section-title">
        {s.question}
      </h2>
      {view.invitation ? (
        <p className="audit__invitation">
          {fill(invitation.before, { domain: view.domain })}
          <a href={invitation.href}>{invitation.linkText}</a>
          {invitation.after}
        </p>
      ) : view.fixFirst.length === 0 ? (
        <p className="audit__plain">{view.fixFirstEmpty}</p>
      ) : (
        <>
          <p className="audit__intro">{s.intro}</p>
          <ol className="fix-list" role="list">
            {view.fixFirst.map((row) => (
              <li key={row.id} className="fix">
                <h3 className="fix__title">
                  <SeverityTag severity={row.severity} /> {row.title}
                </h3>
                <p className="fix__what">{row.whatFailed}</p>
                {row.why && <p className="fix__why">{row.why}</p>}
                {row.note && <CheckerNote note={row.note} />}
                <p className="fix__links">
                  <a href={row.setupStep}>{s.fixLink}</a>
                  {row.specUrl && <a href={row.specUrl}>{s.specLink}</a>}
                </p>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/** The P0 and P1 checks this run could not measure. Nothing at all when there are none. */
export function NotChecked({ view }: { view: ResultView }) {
  const s = t.notChecked;
  if (view.unmeasured.length === 0) return null;
  return (
    <section className="audit__section" aria-labelledby="not-checked">
      <h2 id="not-checked" className="audit__section-title">
        {s.question}
      </h2>
      <div className="unmeasured">
        <h3 className="unmeasured__title">{s.unmeasured.title}</h3>
        <p className="audit__intro">{s.unmeasured.intro}</p>
        <ul className="unmeasured__list" role="list">
          {view.unmeasured.map((row) => (
            <li key={row.id}>
              <p className="unmeasured__name">
                <SeverityTag severity={row.severity} /> {row.title}
              </p>
              <p className="unmeasured__why">
                {s.unmeasured.why} {row.reasonText}.
              </p>
              {row.note && <CheckerNote note={row.note} />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The one line after "Working", to the domain's agent-readiness audit on Ora (R63). Nothing otherwise. */
export function PassingLine({ view }: { view: ResultView }) {
  if (!view.passingLine) return null;
  return (
    <p className="audit__passing">
      {t.passing.before}
      <TrackedLink
        href={fill(t.passing.href, { domain: view.domain })}
        event="ora_audit_clicked"
        eventProps={{ domain: view.domain }}
      >
        {t.passing.linkText}
      </TrackedLink>
    </p>
  );
}

/** The whole answer for a domain with a stored result. */
export function AuditResult({ view }: { view: ResultView }) {
  const again = view.checkAgain;
  const notes = {
    available: fill(t.checkAgain.available, { relative: view.lastRun.relative }),
    waiting: fill(t.checkAgain.waiting, {
      time: again.availableAt?.absolute ?? "",
      relative: again.availableAt?.relative ?? "",
    }),
    opened: t.checkAgain.opened,
  };
  return (
    <article className="audit">
      <ResultViewed domain={view.domain} verdict={view.headline.kind} />
      <AuditHeading
        domain={view.domain}
        verdict={view.headline.text}
        kind={view.headline.kind}
        state={view.headline.state}
        plain={!view.isVerdict}
      />
      {view.explain && <p className="audit__explain">{view.explain}</p>}
      <Facts view={view} />
      <ProfileDetails view={view} />
      <CheckProgress
        domain={view.domain}
        autoStart={false}
        lastRun={view.lastRun.iso}
        available={again.available}
        availableAt={again.availableAt?.iso ?? null}
        notes={notes}
        copy={progressCopy}
      />
      <PassingLine view={view} />
      <Offers view={view} />
      <FixFirst view={view} />
      <NotChecked view={view} />
      <p className="audit__report">
        <TrackedLink href={view.reportUrl} event="full_report_clicked" eventProps={{ domain: view.domain }}>
          {t.report.linkText}
        </TrackedLink> {t.report.host}.
      </p>
    </article>
  );
}

/** No result yet: start a check at once. */
export function AuditNotScanned({ domain }: { domain: string }) {
  return (
    <article className="audit">
      <AuditHeading domain={domain} />
      <p className="audit__explain">{t.notScanned.lede}</p>
      <CheckProgress domain={domain} autoStart lastRun={null} copy={progressCopy} />
      <noscript>
        <p className="audit__plain">{t.notScanned.noscript}</p>
      </noscript>
    </article>
  );
}

/** Ora gave no usable answer. Never shows its own text. */
export function AuditUnavailable({ domain, retryAfterSeconds }: { domain: string; retryAfterSeconds?: number }) {
  const message =
    retryAfterSeconds !== undefined
      ? fill(t.error.busy, { wait: waitText(retryAfterSeconds) })
      : fill(t.error.lede, { domain });
  return (
    <article className="audit">
      <AuditHeading domain={domain} />
      <p className="audit__explain" role="status">
        {message}
      </p>
      <p>
        <a className="button button--primary" href={`/audit/${domain}`}>
          {t.error.retry}
        </a>
      </p>
    </article>
  );
}

/** A domain that can't be checked: why, in the domain box's own words, and the box to try again. */
export function AuditInvalid({ message }: { message: string }) {
  return (
    <article className="audit">
      <header className="audit__head">
        <h1 className="audit__title">
          <span className="audit__domain">{t.invalid.heading}</span>
        </h1>
      </header>
      <DomainForm copy={homeContent.check} initialMessage={message} />
    </article>
  );
}
