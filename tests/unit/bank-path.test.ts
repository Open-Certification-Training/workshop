import test from "node:test";
import assert from "node:assert/strict";
import { isBankQuestionPath } from "../../lib/bank/config";

const worktree = "/srv/bank";
const file = "en/5.0-Network-Troubleshooting/5.1/Question-1.json";

test("only question files under the configured exam folders are allowed", () => {
  assert.ok(isBankQuestionPath(worktree, "N10-009/" + file));
  assert.ok(!isBankQuestionPath(worktree, "220-1101/" + file));
  assert.ok(
    isBankQuestionPath(worktree, "220-1101/" + file, ["N10-009", "220-1101"]),
  );
  assert.ok(!isBankQuestionPath(worktree, "N10-009/" + file, ["220-1101"]));
});

test("the path must have the bank's shape and stay inside the checkout", () => {
  assert.ok(!isBankQuestionPath(worktree, "N10-009/en/5.0/Question-1.json"));
  assert.ok(
    !isBankQuestionPath(worktree, "N10-009/" + file.replace(".json", ".txt")),
  );
  assert.ok(!isBankQuestionPath(worktree, "/N10-009/" + file));
  assert.ok(!isBankQuestionPath(worktree, "../N10-009/" + file));
  assert.ok(
    !isBankQuestionPath(worktree, "N10-009/en/a b/5.1/Question-1.json"),
  );
  // Exam names are matched literally, not as patterns.
  assert.ok(!isBankQuestionPath(worktree, "N10X009/" + file, ["N10.009"]));
  assert.ok(isBankQuestionPath(worktree, "N10.009/" + file, ["N10.009"]));
});
