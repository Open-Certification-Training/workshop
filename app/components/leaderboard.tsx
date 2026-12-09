import Link from "next/link";
import { contributorStandings } from "@/lib/data/proposals";

export default async function ContributorLeaderboard() {
  const standings = await contributorStandings();

  if (!standings.length) {
    return (
      <section className="list-panel empty">
        <h2>No published contributions yet</h2>
        <p className="muted">
          The first contributor will appear here when their proposal is
          published.
        </p>
        <Link className="btn btn-primary mt-3" href="/questions">
          Browse questions
        </Link>
      </section>
    );
  }

  return (
    <div className="list-panel table-responsive">
      <table className="table align-middle mb-0 leaderboard-table">
        <caption className="visually-hidden">
          All-time contributor rankings
        </caption>
        <thead className="table-light">
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Contributor</th>
            <th scope="col" className="text-end">
              Published
            </th>
          </tr>
        </thead>
        <tbody>
          {standings.map((entry) => {
            const edits = entry.total - entry.originals;
            return (
              <tr key={entry.author_id}>
                <td>{entry.rank}</td>
                <th scope="row">
                  <span className="text-break">{entry.display_name}</span>
                  <small className="d-block fw-normal muted">
                    {entry.originals} new question
                    {entry.originals === 1 ? "" : "s"}
                    {" · "}
                    {edits} edit{edits === 1 ? "" : "s"}
                  </small>
                </th>
                <td className="text-end fw-semibold">{entry.total}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
