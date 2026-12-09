import Link from "next/link";
import { redirect } from "next/navigation";
import { member } from "@/lib/session";
import {
  countPendingReviews,
  listPendingReviews,
  type ReviewKind,
} from "@/lib/data/proposals";
import { location } from "@/lib/questions";
import { Crumb, date } from "../components/ui";
import { Refresh } from "../components/refresh";

export const metadata = { title: "Review queue" };

const KINDS: [ReviewKind | null, string, string][] = [
  [null, "", "All"],
  ["new", "?kind=new", "New questions"],
  ["edit", "?kind=edit", "Corrections"],
];

export default async function ReviewQueue({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const user = await member();
  if (!user) redirect("/sign-in?next=/review-queue");
  if (!user.reviewer)
    return (
      <div className="compact">
        <Crumb>Review queue</Crumb>
        <h1>Reviewer access required</h1>
        <p className="summary">
          A maintainer can grant review access to your verified account.
        </p>
        <Link href="/proposals" className="btn btn-light mt-3">
          View proposals
        </Link>
      </div>
    );
  const param = (await searchParams).kind;
  const kind: ReviewKind | null =
    param === "new" || param === "edit" ? param : null;
  const [pending, counts] = await Promise.all([
    listPendingReviews(user.id, kind),
    Promise.all(KINDS.map(([k]) => countPendingReviews(user.id, k))),
  ]);
  return (
    <div className="compact">
      <Crumb>Review queue</Crumb>
      <div className="hero">
        <div>
          <h1>Review queue</h1>
          <p className="summary">
            Review new questions and corrections, starting with the oldest.
          </p>
        </div>
      </div>
      <Refresh enabled />
      <nav className="view-tabs" aria-label="Proposal kinds">
        {KINDS.map(([k, href, label], i) => (
          <Link
            className={kind === k ? "active" : ""}
            aria-current={kind === k ? "page" : undefined}
            href={href || "/review-queue"}
            key={label}
          >
            {label}
            <span className="n">{counts[i]}</span>
          </Link>
        ))}
      </nav>
      <section className="list-panel" aria-label="Proposals awaiting review">
        {pending.map((p) => (
          <Link className="bank-row" key={p.id} href={"/proposals/" + p.id}>
            <div>
              <div className="row-meta">
                <span>{p.is_new ? "New question" : "Correction"}</span>
                <span>
                  {p.author_name} · {date(p.submitted_at)}
                </span>
                <span>{location(p.path).objectiveTitle}</span>
              </div>
              <span className="row-title">{p.prompt}</span>
            </div>
            <span className="arrow" aria-hidden="true">
              ›
            </span>
          </Link>
        ))}
        {!pending.length && (
          <div className="empty">
            <h2>
              {kind === "new"
                ? "No new questions awaiting your review"
                : kind === "edit"
                  ? "No corrections awaiting your review"
                  : "No proposals awaiting your review"}
            </h2>
            <p className="muted">
              Submissions from other contributors will appear here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
