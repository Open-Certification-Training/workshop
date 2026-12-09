import test from "node:test";
import assert from "node:assert/strict";
import { canReviewProposal, reviewBlocker } from "../../lib/review-access";

const author = "author-1";
const contributor = { id: "user-2", maintainer: false, reviewer: false };
const reviewer = { id: "user-3", maintainer: false, reviewer: true };
const maintainer = { id: "user-4", maintainer: true, reviewer: true };

test("signed-out visitors and contributors without access cannot review", () => {
  for (const viewer of [null, contributor]) {
    assert.equal(canReviewProposal(viewer, author), false);
    assert.equal(
      reviewBlocker(viewer, author),
      "Verified reviewer access is required.",
    );
  }
});

test("granted reviewers and maintainers can decide another author's proposal", () => {
  // The rule no longer depends on the proposal kind: new questions and
  // corrections to existing questions are reviewed by the same people.
  for (const viewer of [reviewer, maintainer]) {
    assert.equal(canReviewProposal(viewer, author), true);
    assert.equal(reviewBlocker(viewer, author), "");
  }
});

test("a maintainer flag alone grants review access", () => {
  const viewer = { id: "user-5", maintainer: true, reviewer: false };
  assert.equal(canReviewProposal(viewer, author), true);
});

test("nobody decides their own proposal, maintainers included", () => {
  for (const viewer of [reviewer, maintainer]) {
    assert.equal(canReviewProposal(viewer, viewer.id), false);
    assert.equal(
      reviewBlocker(viewer, viewer.id),
      "Another reviewer must decide your own proposal.",
    );
  }
});
