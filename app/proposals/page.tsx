import Link from "next/link";
import { member } from "@/lib/session";
import {
  countProposalViews,
  firstProposalOutcomes,
  listProposals,
  type ProposalView,
} from "@/lib/data/proposals";
import { listOpenHistoryFlags, pilotStageCounts } from "@/lib/data/activity";
import { Crumb, date, Status } from "../components/ui";
import { location } from "@/lib/questions";
import { moderate } from "../components/discussion-actions";
export const metadata = { title: "Proposals" };
export default async function Proposals({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const u = await member(),
    { view } = await searchParams;
  const list = await listProposals(u?.id || "", view || "all");
  const counts = await countProposalViews(u?.id || "");
  const flags = u?.maintainer ? await listOpenHistoryFlags() : [];
  const first = u?.maintainer ? await firstProposalOutcomes() : null;
  const activity = u?.maintainer ? await pilotStageCounts() : [];
  return (
    <>
      <Crumb>Proposals</Crumb>
      <div className="hero">
        <div>
          <h1>Proposals</h1>
          <p className="summary">
            Follow suggested edits and original questions through review.
          </p>
        </div>
        <Link href="/editor" className="btn btn-primary">
          Propose a question
        </Link>
      </div>
      <nav className="view-tabs" aria-label="Proposal views">
        {(
          [
            ["all", "All proposals"],
            ["review", "Needs review"],
            ...(u ? [["mine", "My proposals"]] : []),
          ] as [ProposalView, string][]
        ).map(([key, label]) => (
          <Link
            className={(view || "all") === key ? "active" : ""}
            aria-current={(view || "all") === key ? "page" : undefined}
            href={"?view=" + key}
            key={key}
          >
            {label}
            <span className="n">{counts[key]}</span>
          </Link>
        ))}
      </nav>
      <section className="list-panel">
        {list.map((p) => (
          <Link className="bank-row" key={p.id} href={"/proposals/" + p.id}>
            <div>
              <div className="row-meta">
                <Status value={p.status} />
                <span>
                  {p.retire
                    ? "Retirement"
                    : p.base_sha
                      ? "Suggested edit"
                      : "New question"}
                </span>
                <span>{location(p.path).objectiveTitle}</span>
                <span>
                  {p.author_name} · {date(p.updated)}
                </span>
              </div>
              <span className="row-title">
                {p.body.questionText || "Untitled draft"}
              </span>
            </div>
            <span className="arrow" aria-hidden="true">
              ›
            </span>
          </Link>
        ))}
        {!list.length && (
          <div className="empty">
            <h2>No proposals here yet</h2>
            <p className="muted">
              A suggested edit or new question will appear here after
              submission. Your drafts appear under My proposals.
            </p>
          </div>
        )}
      </section>
      {u?.maintainer && (
        <section className="section-block">
          <h2>Pilot activity</h2>
          {activity.length > 0 && (
            <ul>
              {activity.map((a) => (
                <li key={a.stage}>
                  {a.stage} · {a.n} contributor{Number(a.n) === 1 ? "" : "s"}
                </li>
              ))}
            </ul>
          )}
          <div className="tiles">
            <div>
              <strong>{first?.submitted}</strong>
              <span>First-time contributors who submitted</span>
            </div>
            <div>
              <strong>{first?.published}</strong>
              <span>Had their first proposal published</span>
            </div>
            <div>
              <strong>{first?.unassisted}</strong>
              <span>Published without Git help</span>
            </div>
          </div>
          <p className="muted mb-0">
            Open a proposal to see its submission time, reviewer response, and
            feedback.
          </p>
        </section>
      )}
      {flags.length > 0 && (
        <section className="section-block">
          <h2>Historical matches needing review</h2>
          {flags.map((f) => (
            <div className="event" key={f.id}>
              <p>{f.detail}</p>
              <small>
                {f.path} · {f.sha.slice(0, 7)}
              </small>
              <form action={moderate}>
                <input type="hidden" name="id" value={f.id} />
                <button name="action" value="flag" className="btn btn-light">
                  Mark reviewed
                </button>
              </form>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
