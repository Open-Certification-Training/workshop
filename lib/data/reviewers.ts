// Verified reviewers: maintainer-granted access to review proposals.
import type { PoolClient } from "pg";
import { pool, row, rows } from "../db";

export async function hasReviewerGrant(
  userId: string,
  transaction?: PoolClient,
) {
  const result = await rows(
    "select user_id from verified_reviewers where user_id=$1" +
      (transaction ? " for share" : ""),
    [userId],
    transaction,
  );
  return result.length > 0;
}

export { canReviewProposal, reviewBlocker } from "../review-access";

export async function listReviewers() {
  return rows<{ id: string; name: string }>(
    'select u.id,u.name from verified_reviewers r join "user" u on u.id=r.user_id order by u.name,u.id',
  );
}

/** The account with this verified email, ignoring case. */
export async function findVerifiedUser(email: string) {
  return row<{ id: string; name: string; email: string }>(
    'select id, name, email from "user" where lower(email)=lower($1) and "emailVerified"',
    [email],
  );
}

export async function grantReviewer(userId: string, grantedBy: string) {
  await pool.query(
    "insert into verified_reviewers(user_id,verified_by) values($1,$2) on conflict do nothing",
    [userId, grantedBy],
  );
}

export async function revokeReviewer(userId: string) {
  await pool.query("delete from verified_reviewers where user_id=$1", [userId]);
}
