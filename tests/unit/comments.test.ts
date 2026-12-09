import test from "node:test";
import assert from "node:assert/strict";
import {
  canDeleteComment,
  canEditComment,
  checkCommentBody,
  commentText,
} from "../../lib/comments";

const mine = {
  author_id: "author",
  body: "The wording could be clearer.",
  hidden: false,
  deleted: null as Date | null,
};

test("only the author may edit or delete a live comment", () => {
  assert.ok(canEditComment(mine, "author"));
  assert.ok(canDeleteComment(mine, "author"));
  for (const viewer of ["someone-else", "", null, undefined]) {
    assert.equal(canEditComment(mine, viewer), false);
    assert.equal(canDeleteComment(mine, viewer), false);
  }
});

test("a deleted comment keeps its place but shows a placeholder and no actions", () => {
  const gone = { ...mine, body: "", deleted: new Date() };
  assert.equal(commentText(gone), "Comment deleted.");
  assert.equal(canEditComment(gone, "author"), false);
  assert.equal(canDeleteComment(gone, "author"), false);
});

test("maintainer hiding stays separate from author deletion", () => {
  const hidden = { ...mine, hidden: true };
  assert.equal(commentText(hidden), "Comment hidden by a maintainer.");
  // The author cannot edit a hidden comment back into view, but may delete it.
  assert.equal(canEditComment(hidden, "author"), false);
  assert.ok(canDeleteComment(hidden, "author"));
  assert.equal(
    commentText({ ...hidden, deleted: new Date() }),
    "Comment deleted.",
  );
  assert.equal(commentText(mine), mine.body);
});

test("comment bodies must be non-empty and at most 8,000 characters", () => {
  assert.equal(checkCommentBody("ok"), "");
  assert.equal(checkCommentBody("x".repeat(8000)), "");
  assert.ok(checkCommentBody(""));
  assert.ok(checkCommentBody("x".repeat(8001)));
});
