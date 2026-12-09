import Link from "next/link";
import { countQuestionsByDomain } from "@/lib/data/questions";
import {
  countOpenProposalsByExam,
  countPendingReviews,
  listWorkInProgress,
} from "@/lib/data/proposals";
import { member } from "@/lib/session";
import { examTitle, location } from "@/lib/questions";
import { date, Status } from "./components/ui";
import { WithdrawButton } from "./proposals/withdraw-button";
import { authorExit } from "@/lib/proposals";

const description =
  "Write, correct and discuss free practice questions for IT certification exams. Every change is reviewed by verified reviewers and published under CC BY 4.0.";
export const metadata = {
  title: {
    absolute: "Question Workshop · Open certification practice questions",
  },
  description,
  openGraph: {
    title: "Question Workshop",
    description,
    type: "website",
    siteName: "Question Workshop",
  },
};

const plural = (n: number, word: string) =>
  n + " " + word + (n === 1 ? "" : "s");

export default async function Home() {
  const u = await member();
  const [domains, open, mine, awaiting] = await Promise.all([
    countQuestionsByDomain(),
    countOpenProposalsByExam(),
    u ? listWorkInProgress(u.id) : [],
    u?.reviewer ? countPendingReviews(u.id) : 0,
  ]);
  const inReview = new Map(open.map((r) => [r.exam, Number(r.n)]));
  const exams = [...new Set(domains.map((d) => d.exam))].map((exam) => {
    const own = domains.filter((d) => d.exam === exam);
    return {
      exam,
      domains: own,
      published: own.reduce((sum, d) => sum + d.n, 0),
      inReview: inReview.get(exam) || 0,
    };
  });

  return (
    <>
      {u ? (
        <div className="cta cta-compact">
          <div>
            <h1>
              Welcome back, {u.name.trim().split(/\s+/)[0] || "contributor"}
            </h1>
            <p>Pick up where you left off, or start something new.</p>
          </div>
          <div className="actions">
            <Link className="btn btn-light" href="/editor">
              <span aria-hidden="true">＋ </span>Propose a question
            </Link>
            <Link className="btn btn-outline-light" href="/questions">
              Improve an existing question
            </Link>
          </div>
        </div>
      ) : (
        <div className="cta">
          <h1>Help the next generation of IT professionals get certified</h1>
          <p>
            Every question you write, correct, or discuss becomes free practice
            material for people studying for their certification. Share what you
            know.
          </p>
          <div className="actions">
            <Link className="btn btn-light" href="/editor">
              <span aria-hidden="true">＋ </span>Propose a question
            </Link>
            <Link className="btn btn-outline-light" href="/questions">
              Browse questions
            </Link>
          </div>
          <ul className="cta-trust">
            <li>Free to use</li>
            <li>Licensed CC BY 4.0</li>
            <li>Every change reviewed by verified reviewers</li>
          </ul>
        </div>
      )}

      {awaiting > 0 && (
        <Link className="review-callout" href="/review-queue">
          <strong>{plural(awaiting, "proposal")}</strong> awaiting your review
          <span className="arrow" aria-hidden="true">
            ›
          </span>
        </Link>
      )}

      {u && (
        <section aria-labelledby="your-work">
          <div className="result-head">
            <h2 id="your-work">Your work in progress</h2>
            <Link href="/proposals?view=mine">All your proposals</Link>
          </div>
          <div className="list-panel">
            {mine.map((p) => {
              const exit = authorExit(p);
              return (
                <div className="bank-row wip-row" key={p.id}>
                  <Link className="wip-link" href={"/proposals/" + p.id}>
                    <div>
                      <div className="row-meta">
                        <Status value={p.status} />
                        <span>
                          {p.base_sha ? "Suggested edit" : "New question"}
                        </span>
                        <span>Updated {date(p.updated)}</span>
                      </div>
                      <span className="row-title">
                        {p.text || "Untitled draft"}
                      </span>
                    </div>
                    <span className="arrow" aria-hidden="true">
                      ›
                    </span>
                  </Link>
                  {exit && <WithdrawButton id={p.id} exit={exit} compact />}
                </div>
              );
            })}
            {!mine.length && (
              <div className="empty">
                <h3>Nothing in progress</h3>
                <p className="muted">
                  Drafts and proposals under review appear here.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="exams">
        <div className={u ? "result-head" : "explain-head"}>
          <h2 id="exams">{u ? "Exams" : "Browse the question bank"}</h2>
        </div>
        <form className="home-search" action="/questions" role="search">
          <label className="visually-hidden" htmlFor="home-q">
            Search questions
          </label>
          <div className="search-field">
            <input
              id="home-q"
              name="q"
              type="search"
              className="form-control"
              placeholder="Search questions, e.g. DNS or VLAN"
            />
          </div>
          <button className="btn btn-primary">Search</button>
        </form>
        {exams.map((e) => (
          <div className="list-panel exam-card" key={e.exam}>
            <Link
              className="bank-row exam-row"
              href={"/questions?exam=" + encodeURIComponent(e.exam)}
            >
              <span className="row-title">{examTitle(e.exam)}</span>
              <span className="exam-summary">
                {plural(e.published, "question")}
                {e.inReview > 0 && " · " + e.inReview + " in review"}
              </span>
              <span className="arrow" aria-hidden="true">
                ›
              </span>
            </Link>
            <ul className="domain-list">
              {e.domains.map((d) => (
                <li key={d.domain}>
                  <Link
                    href={
                      "/questions?" +
                      new URLSearchParams({ exam: e.exam, domain: d.domain })
                    }
                  >
                    <span>
                      {location(e.exam + "/en/" + d.domain).domainTitle}
                    </span>
                    <span className="n">{d.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!exams.length && (
          <div className="list-panel empty">
            <h3>No exams yet</h3>
            <p className="muted">
              Exams appear here once the question bank is indexed.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
