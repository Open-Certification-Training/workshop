import test from "node:test";
import assert from "node:assert/strict";
import {
  authorExit,
  CLOSED_STATUSES,
  OPEN_STATUSES,
  PENDING_SYNC_STATUSES,
  AUTHOR_EDITABLE_STATUSES,
  ProposalStatus,
  statusIn,
} from "../../lib/proposals";

const {
  Draft,
  Submitted,
  Approved,
  ChangesRequested,
  Published,
  Declined,
  Withdrawn,
} = ProposalStatus;

test("a draft can be deleted, never withdrawn", () => {
  assert.equal(authorExit({ status: Draft, merged_sha: null }), "delete");
});

test("public proposals that are not merged can be withdrawn", () => {
  for (const status of [Submitted, ChangesRequested, Approved])
    assert.equal(authorExit({ status, merged_sha: null }), "withdraw", status);
});

test("a merged proposal can no longer be withdrawn", () => {
  assert.equal(authorExit({ status: Approved, merged_sha: "abc123" }), null);
});

test("closed proposals offer no way out", () => {
  for (const status of [Published, Declined, Withdrawn])
    assert.equal(authorExit({ status, merged_sha: null }), null, status);
});

test("withdrawn proposals are closed and leave review and sync", () => {
  assert.ok(statusIn(Withdrawn, CLOSED_STATUSES));
  assert.ok(!statusIn(Withdrawn, OPEN_STATUSES));
  assert.ok(!statusIn(Withdrawn, PENDING_SYNC_STATUSES));
  assert.ok(!statusIn(Withdrawn, AUTHOR_EDITABLE_STATUSES));
});
