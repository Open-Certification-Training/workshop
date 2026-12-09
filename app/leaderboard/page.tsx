import ContributorLeaderboard from "../components/leaderboard";
import { Crumb } from "../components/ui";

export const metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return (
    <div className="compact">
      <Crumb>Leaderboard</Crumb>
      <div className="hero">
        <div>
          <h1>Contributor leaderboard</h1>
          <p className="summary">
            Each published question or edit counts once. Contributors with the
            same all-time total share a rank.
          </p>
        </div>
      </div>
      <ContributorLeaderboard />
    </div>
  );
}
