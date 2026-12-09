import test from "node:test";
import assert from "node:assert/strict";
import { pullRequestBody, requiredChecks } from "../../lib/github-checks";

const run = (
  name: string,
  status: string,
  conclusion: string | null = null,
) => ({
  name,
  status,
  conclusion,
});
test("a merge waits until every required check has reported", () => {
  assert.deepEqual(requiredChecks(["Quality gate"], [], []), {
    state: "pending",
    waiting: ["Quality gate"],
  });
  assert.deepEqual(
    requiredChecks(["Quality gate"], [run("Quality gate", "in_progress")], []),
    { state: "pending", waiting: ["Quality gate"] },
  );
});
test("passing, skipped and neutral check runs satisfy the gate; others fail it", () => {
  assert.deepEqual(
    requiredChecks(
      ["Quality gate", "Spelling"],
      [
        run("Quality gate", "completed", "success"),
        run("Spelling", "completed", "skipped"),
      ],
      [],
    ),
    { state: "passed" },
  );
  assert.deepEqual(
    requiredChecks(
      ["Quality gate", "Legacy CI"],
      [run("Quality gate", "completed", "failure")],
      [{ context: "Legacy CI", state: "pending" }],
    ),
    { state: "failed", failed: ["Quality gate"] },
  );
});
test("a commit status can satisfy a required context", () => {
  assert.deepEqual(
    requiredChecks(
      ["Legacy CI"],
      [],
      [{ context: "Legacy CI", state: "success" }],
    ),
    { state: "passed" },
  );
  assert.deepEqual(
    requiredChecks(
      ["Legacy CI"],
      [],
      [{ context: "Legacy CI", state: "error" }],
    ),
    { state: "failed", failed: ["Legacy CI"] },
  );
});
test("pull request bodies link back to the workshop proposal", () => {
  const id = "fd0cae78-bc6d-422a-b036-30c1ecb3abd1";
  assert.equal(
    pullRequestBody(" Fix the answer. ", "https://workshop.certprep.org/", id),
    `Fix the answer.\n\nReviewed in Question Workshop: https://workshop.certprep.org/proposals/${id}`,
  );
  assert.equal(pullRequestBody(null, undefined, id), "");
});
