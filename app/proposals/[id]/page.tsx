import Link from "next/link";
import { notFound } from "next/navigation";
import { member } from "@/lib/session";
import { getVisibleProposal } from "@/lib/data/proposals";
import { getQuestion } from "@/lib/data/questions";
import { listReviews } from "@/lib/data/reviews";
import { listProposalComments } from "@/lib/data/comments";
import { getCreditProfile } from "@/lib/data/credit";
import {
  AUTHOR_EDITABLE_STATUSES,
  authorExit,
  CLOSED_STATUSES,
  OPEN_STATUSES,
  PENDING_SYNC_STATUSES,
  ProposalStatus,
  statusIn,
} from "@/lib/proposals";
import { checkQuestion } from "@/lib/validate";
import { describeChanges, location, uuidPattern } from "@/lib/questions";
import {
  Crumb,
  Status,
  QuestionCard,
  Discussion,
  Progress,
} from "@/app/components/ui";
import { QuestionDiff } from "@/app/components/diff";
import { ReviewForm } from "./review";
import { Refresh } from "@/app/components/refresh";
import { canReviewProposal } from "@/lib/data/reviewers";
import { updateCredit } from "../actions";
import { WithdrawButton } from "../withdraw-button";
import { listOtherOpenProposals } from "@/lib/data/retirements";
import { RetireForm } from "@/app/components/retire-form";
export const metadata = { title: "Proposal" };
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  const u = await member();
  const p = await getVisibleProposal(id, u?.id || "");
  if (!p) notFound();
  const q = await getQuestion(p.qid),
    own = p.author_id === u?.id,
    exit = own ? authorExit(p) : null;
  const events = await listReviews(id),
    comments = await listProposalComments(id);
  const credit = own ? await getCreditProfile(u!.id) : null;
  const kind = p.retire
    ? "Retirement"
    : p.base_body
      ? "Suggested edit"
      : "Original question";
  // A retirement waits for other open proposals on its question.
  const blockers =
    p.retire && statusIn(p.status, OPEN_STATUSES)
      ? await listOtherOpenProposals(p.qid, id)
      : [];
  const validation = checkQuestion(p.body),
    changes = p.base_body ? describeChanges(p.base_body, p.body) : [];
  const opened = p.submitted ? new Date(p.submitted).getTime() : null;
  const wait = opened
    ? Math.max(
        0,
        Math.round(
          // eslint-disable-next-line react-hooks/purity -- server component, rendered once per request
          ((p.reviewed ? new Date(p.reviewed).getTime() : Date.now()) -
            opened) /
            60000,
        ),
      )
    : null;
  const canReview =
    p.status === ProposalStatus.Submitted && canReviewProposal(u, p.author_id);
  const waited =
    wait === null
      ? ""
      : wait < 60
        ? wait + " min"
        : Math.round(wait / 60) + " hours";
  return (
    <div className={canReview ? "review-page" : "compact"}>
      <Crumb>
        <Link href="/proposals">Proposals</Link>
        <span>/</span>
        {kind}
      </Crumb>
      <div className="hero">
        <div>
          <Status value={p.status} />
          <h1 className="mt-2">{kind}</h1>
          <p className="summary">
            {p.author_name} · {location(p.path).objectiveTitle}
          </p>
        </div>
        {own && (statusIn(p.status, AUTHOR_EDITABLE_STATUSES) || exit) && (
          <div className="actions hero-actions">
            {statusIn(p.status, AUTHOR_EDITABLE_STATUSES) && !p.retire && (
              <Link className="btn btn-primary" href={"/editor?proposal=" + id}>
                {p.status === ProposalStatus.Draft
                  ? "Continue draft"
                  : "Revise proposal"}
              </Link>
            )}
            {exit && (
              <WithdrawButton
                id={id}
                exit={exit}
                version={p.version}
                back="/proposals?view=mine"
              />
            )}
          </div>
        )}
      </div>
      <Refresh enabled={statusIn(p.status, PENDING_SYNC_STATUSES)} />
      <Progress
        status={p.status}
        note={
          p.status === ProposalStatus.Submitted
            ? "Awaiting review by a verified reviewer."
            : p.status === ProposalStatus.Approved
              ? p.retire
                ? "Approved. The question is retired once the default-branch commit is indexed."
                : "Approved. Publication is waiting for the default-branch commit."
              : undefined
        }
      />
      {u?.reviewer && (
        <p>
          <Link href="/review-queue">Back to review queue</Link>
        </p>
      )}
      {u?.reviewer && own && p.status === ProposalStatus.Submitted && (
        <p className="muted">Another reviewer must decide your own proposal.</p>
      )}
      {p.sync_error && (
        <p className="alert alert-warning">
          Repository synchronization needs attention.{" "}
          {u?.maintainer
            ? p.sync_error
            : "A maintainer can inspect the integration."}
        </p>
      )}
      {q && (
        <p>
          <Link href={"/questions/" + p.qid}>Open published question</Link>
          {p.pr_url && (
            <>
              {" "}
              · <a href={p.pr_url}>GitHub pull request #{p.pr}</a>
            </>
          )}
        </p>
      )}
      {!q && p.pr_url && (
        <p>
          <a href={p.pr_url}>GitHub pull request #{p.pr}</a>
        </p>
      )}
      <div className={canReview ? "review-grid" : undefined}>
        <div className="review-main">
          {p.retire && (
            <p className="alert alert-danger">
              {p.status === ProposalStatus.Published
                ? "This question was removed from the bank. Its page and history remain available."
                : "This proposal asks to remove the question from the bank. Its page and history remain available after retirement."}
            </p>
          )}
          {blockers.length > 0 && (
            <div className="alert alert-warning">
              Other open proposals target this question. Decide them before
              approving its retirement:{" "}
              {blockers.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && ", "}
                  <Link href={"/proposals/" + b.id}>{b.status}</Link>
                </span>
              ))}
            </div>
          )}
          {own && p.retire && p.status === ProposalStatus.ChangesRequested && (
            <section className="section-block">
              <h2>Revise retirement</h2>
              <RetireForm
                proposal={{ id, version: p.version }}
                rationale={p.rationale}
                source={p.source}
              />
            </section>
          )}
          <QuestionDiff
            base={p.base_body || null}
            next={p.body}
            retire={p.retire}
          />
          <section className="section-block">
            <h2>Review details</h2>
            <h3>Rationale</h3>
            <p className="pre">{p.rationale || "No rationale yet."}</p>
            {p.source && (
              <p>
                <a href={p.source} rel="noreferrer">
                  Contributor’s source reference
                </a>
              </p>
            )}
            {p.discussion_id && (
              <p>
                <Link
                  href={"/questions/" + p.qid + "#comment-" + p.discussion_id}
                >
                  Original discussion
                </Link>
              </p>
            )}
            <h3>Automated checks</h3>
            <p>
              {validation || "Passed question schema and answer validation."}
            </p>
            {p.checks?.length > 0 && (
              <ul>
                {p.checks.map((c, i) => (
                  <li key={i}>
                    {c.name} · {c.state}
                  </li>
                ))}
              </ul>
            )}
            {p.retire && (
              <>
                <h3>Change</h3>
                <ul>
                  <li>Question retired. Removed from {p.path}.</li>
                </ul>
              </>
            )}
            {p.base_body && !p.retire && (
              <>
                <h3>Changes from the submitted base</h3>
                <ul>
                  {changes.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                  {!changes.length && <li>No changes yet.</li>}
                </ul>
              </>
            )}
            {q &&
              p.base_sha &&
              q.sha !== p.base_sha &&
              p.status !== ProposalStatus.Published && (
                <div className="mt-3">
                  <h3>Newer published version</h3>
                  <QuestionCard q={q.body} />
                </div>
              )}
          </section>
        </div>
        {canReview && (
          <aside className="review-side">
            <ReviewForm id={id} version={p.version}>
              <ul className="checklist">
                <li className={validation ? "todo" : "done"}>
                  {validation
                    ? "Automated checks failed"
                    : "Automated checks passed"}
                </li>
                {waited && <li className="info">Waiting {waited}</li>}
              </ul>
            </ReviewForm>
          </aside>
        )}
        <div className="review-rest">
          {events.length > 0 && (
            <section className="section-block">
              <h2>Review history</h2>
              {events.map((e) => (
                <div className="event" key={e.id}>
                  <div className="meta">
                    <strong>{e.event}</strong>
                    <span>
                      {e.actor} ·{" "}
                      {new Date(e.created).toLocaleString("en-US", {
                        timeZone: "UTC",
                      })}{" "}
                      UTC
                    </span>
                  </div>
                  {e.note && <p className="pre">{e.note}</p>}
                </div>
              ))}
              {wait !== null && (
                <p className="small-note muted mt-3 mb-0">
                  Reviewer wait · {waited}
                </p>
              )}
            </section>
          )}
          {own && !p.merged_sha && !statusIn(p.status, CLOSED_STATUSES) && (
            <section className="section-block">
              <h2>Public commit credit</h2>
              <p>
                {p.credit
                  ? p.credit.name + " <" + p.credit.email + ">"
                  : "No public commit credit selected."}
              </p>
              <Link href="/settings">Manage GitHub attribution</Link>
              {(credit?.selected || p.credit) && (
                <form action={updateCredit} className="actions mt-2">
                  <input type="hidden" name="id" value={id} />
                  {credit?.selected && (
                    <button className="btn btn-light" name="on" value="yes">
                      Use {credit.login} &lt;{credit.selected}&gt;
                    </button>
                  )}
                  {p.credit && (
                    <button className="btn btn-light" name="on" value="no">
                      Remove credit
                    </button>
                  )}
                </form>
              )}
            </section>
          )}
          {p.status !== ProposalStatus.Draft && (
            <Discussion items={comments} pid={id} viewer={u} />
          )}
        </div>
      </div>
    </div>
  );
}
