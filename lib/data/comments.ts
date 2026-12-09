// Discussion comments on published questions and on proposals.
import type { PoolClient } from "pg";
import { pool, row, rows, type Queryable } from "../db";
import type { CommentRow } from "./types";

export async function listQuestionComments(qid: string) {
  return rows<CommentRow>(
    "select * from comments where qid=$1 order by created",
    [qid],
  );
}

export async function listProposalComments(proposal: string) {
  return rows<CommentRow>(
    "select * from comments where proposal=$1 order by created",
    [proposal],
  );
}

/** Visible comments per question, for the given questions. */
export async function countVisibleComments(qids: string[]) {
  return new Map(
    (
      await rows<{ qid: string; n: string }>(
        "select qid,count(*) as n from comments where qid=any($1) and not hidden and deleted is null group by qid",
        [qids],
      )
    ).map((r) => [r.qid, Number(r.n)]),
  );
}

export async function visibleCommentExists(
  id: string,
  qid: string,
  cx?: Queryable,
) {
  return (
    (
      await rows(
        "select 1 from comments where id=$1 and qid=$2 and not hidden and deleted is null",
        [id, qid],
        cx,
      )
    ).length > 0
  );
}

export async function insertComment(c: {
  qid: string | null;
  sha: string | null;
  proposal: string | null;
  authorId: string;
  authorName: string;
  body: string;
}) {
  await pool.query(
    "insert into comments(qid,sha,proposal,author_id,author_name,body) values($1,$2,$3,$4,$5,$6)",
    [c.qid, c.sha, c.proposal, c.authorId, c.authorName, c.body],
  );
}

/** Flips a comment's resolved or hidden flag and returns the comment. */
export async function toggleComment(id: string, flag: "resolved" | "hidden") {
  return row<CommentRow>(
    flag === "resolved"
      ? "update comments set resolved=not resolved where id=$1 returning *"
      : "update comments set hidden=not hidden where id=$1 returning *",
    [id],
  );
}

/**
 * Replaces the body of the author's own comment and stamps the edit time.
 * Returns undefined when the comment is not theirs, is deleted or is hidden.
 */
export async function editOwnComment(
  id: string,
  authorId: string,
  body: string,
) {
  return row<CommentRow>(
    "update comments set body=$3, edited=now() where id=$1 and author_id=$2 and deleted is null and not hidden returning *",
    [id, authorId, body],
  );
}

/**
 * Soft-deletes the author's own comment: the row keeps its place in the
 * thread but loses its text. Returns undefined when the comment is not theirs
 * or is already deleted.
 */
export async function deleteOwnComment(id: string, authorId: string) {
  return row<CommentRow>(
    "update comments set body='', deleted=now() where id=$1 and author_id=$2 and deleted is null returning *",
    [id, authorId],
  );
}

/** Moves a question's discussion to its new ID. */
export async function renameCommentsQuestion(
  cx: PoolClient,
  from: string,
  to: string,
) {
  await cx.query("update comments set qid=$2 where qid=$1", [from, to]);
}
