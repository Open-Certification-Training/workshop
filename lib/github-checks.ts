export type CheckRun = {
  name: string;
  status: string;
  conclusion: string | null;
};
export type CommitStatus = { context: string; state: string };
export type RequiredChecks =
  | { state: "passed" }
  | { state: "pending"; waiting: string[] }
  | { state: "failed"; failed: string[] };

const passing = new Set(["success", "neutral", "skipped"]);

// Decides whether the required checks on a proposal commit allow a merge.
// A required context can be satisfied by a check run or a commit status, and
// the most recent run for a name wins, as on GitHub.
export function requiredChecks(
  required: string[],
  runs: CheckRun[],
  statuses: CommitStatus[],
): RequiredChecks {
  const waiting: string[] = [],
    failed: string[] = [];
  for (const name of new Set(required)) {
    const run = runs.find((r) => r.name === name);
    const status = statuses.find((s) => s.context === name);
    if (run) {
      if (run.status !== "completed") waiting.push(name);
      else if (!passing.has(run.conclusion || "")) failed.push(name);
    } else if (status) {
      if (status.state === "pending") waiting.push(name);
      else if (status.state !== "success") failed.push(name);
    } else waiting.push(name);
  }
  if (failed.length) return { state: "failed", failed };
  if (waiting.length) return { state: "pending", waiting };
  return { state: "passed" };
}

export function pullRequestBody(
  rationale: string | null,
  appUrl: string | undefined,
  id: string,
) {
  const link = appUrl
    ? `Reviewed in Question Workshop: ${appUrl.replace(/\/$/, "")}/proposals/${id}`
    : "";
  return [rationale?.trim(), link].filter(Boolean).join("\n\n");
}
