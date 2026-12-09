import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getQuestion,
  listFolderQuestionIds,
  listRevisions,
} from "@/lib/data/questions";
import { listQuestionProposals } from "@/lib/data/proposals";
import { listQuestionComments } from "@/lib/data/comments";
import { getOpenRetirement } from "@/lib/data/retirements";
import { RetireForm } from "@/app/components/retire-form";
import { member } from "@/lib/session";
import { location, uuidPattern } from "@/lib/questions";
import { bank, offline } from "@/lib/bank/config";
import {
  Crumb,
  date,
  Discussion,
  QuestionCard,
  Status,
} from "@/app/components/ui";
export const metadata = { title: "Question" };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ rev?: string }>;
}) {
  const { id } = await params,
    { rev } = await searchParams;
  if (!uuidPattern.test(id)) notFound();
  const q = await getQuestion(id);
  if (!q) notFound();
  const history = await listRevisions(id);
  const shown = rev ? history.find((r) => r.sha === rev) : history[0];
  if (!shown) notFound();
  const loc = location(shown.path),
    u = await member();
  const proposals = await listQuestionProposals(id);
  const openRetirement = q.retired ? undefined : await getOpenRetirement(id);
  const comments = await listQuestionComments(id);
  const current = !q.retired && (!rev || rev === q.sha);
  const siblings = current ? await listFolderQuestionIds(loc.folder) : [];
  const at = siblings.indexOf(id);
  return (
    <div className="compact">
      <Crumb>
        <Link href={"/questions?exam=" + encodeURIComponent(loc.exam)}>
          {loc.exam}
        </Link>
        <span>/</span>Objective {loc.objective.split("-")[0]}
      </Crumb>
      <h1 className="visually-hidden">Question details</h1>
      <div className="hero question-hero">
        <div className="row-meta mb-0">
          <span className="objective">{loc.objectiveTitle}</span>
          {at >= 0 && (
            <span>
              Question {at + 1} of {siblings.length} in this objective
            </span>
          )}
        </div>
        <div className="actions">
          <a href="#discussion" className="btn btn-light">
            Discussion · {comments.length}
          </a>
          {!q.retired && (
            <Link className="btn btn-primary" href={"/editor?question=" + id}>
              Suggest an edit
            </Link>
          )}
        </div>
      </div>
      {rev && rev !== q.sha && (
        <p className="alert alert-info">
          Viewing the revision from {date(shown.at)}.{" "}
          <Link href={"/questions/" + id}>See current question</Link>
        </p>
      )}
      {q.retired && (
        <p className="alert alert-secondary">
          Retired on {date(history[0].at)}. Earlier versions are available
          below.
        </p>
      )}
      {shown.body && (
        <QuestionCard key={shown.sha} q={shown.body} promptAs="h2" />
      )}
      {at >= 0 && siblings.length > 1 && (
        <nav className="question-nav" aria-label="Questions in this objective">
          {at > 0 ? (
            <Link
              className="btn btn-light"
              href={"/questions/" + siblings[at - 1]}
            >
              <span aria-hidden="true">← </span>Previous question
            </Link>
          ) : (
            <span />
          )}
          {at < siblings.length - 1 && (
            <Link
              className="btn btn-light"
              href={"/questions/" + siblings[at + 1]}
            >
              Next question<span aria-hidden="true"> →</span>
            </Link>
          )}
        </nav>
      )}
      <div className="meta mt-2">
        <span>Published {date(shown.at)}</span>
        {offline ? (
          <span>Local Git revision {shown.sha.slice(0, 7)}</span>
        ) : (
          <a
            href={`https://github.com/${bank}/${shown.body ? "blob/" + shown.sha + "/" + shown.path : "commit/" + shown.sha}`}
          >
            Source revision {shown.sha.slice(0, 7)}
          </a>
        )}
      </div>
      <section className="section-block">
        <h2>Publication history</h2>
        {history.map((h) => (
          <div className="event" key={h.sha}>
            <div className="meta">
              <strong>{date(h.at)}</strong>
              <span>{h.author}</span>
              <Link href={"?rev=" + h.sha}>
                View revision {h.sha.slice(0, 7)}
              </Link>
            </div>
            {h.changes.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {proposals
              .filter((p) => p.merged_sha === h.sha)
              .map((p) => (
                <Link key={p.id} href={"/proposals/" + p.id}>
                  View published proposal
                </Link>
              ))}
          </div>
        ))}
      </section>
      {proposals.length > 0 && (
        <section className="section-block">
          <h2>Proposals</h2>
          {proposals.map((p) => (
            <div key={p.id} className="event">
              <Status value={p.status} />{" "}
              {p.retire && <span className="muted">Retirement · </span>}
              <Link href={"/proposals/" + p.id}>{p.body.questionText}</Link>
            </div>
          ))}
        </section>
      )}
      {u && !q.retired && (
        <section className="section-block" id="retire">
          <h2>Retire this question</h2>
          {openRetirement ? (
            <p className="mb-0">
              A retirement of this question is{" "}
              <Link href={"/proposals/" + openRetirement.id}>
                awaiting review
              </Link>
              .
            </p>
          ) : (
            <details>
              <summary>Propose retiring this question</summary>
              <div className="mt-2">
                <RetireForm qid={id} />
              </div>
            </details>
          )}
        </section>
      )}
      <Discussion items={comments} qid={id} sha={shown.sha} viewer={u} />
    </div>
  );
}
