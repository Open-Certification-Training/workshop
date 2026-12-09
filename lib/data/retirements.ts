// Retirement proposals: writes made by the retirement actions, and the open
// proposal checks that keep a retirement from racing other proposals.
import type { PoolClient } from "pg";
import { row, rows } from "../db";
import type { Question } from "../questions";
import { OPEN_STATUSES, ProposalStatus } from "../proposals";
import type { CommitCredit } from "./types";

const { Submitted } = ProposalStatus;

/** Open proposals for a question other than `exceptId`. */
export async function countOtherOpenProposals(
  cx: PoolClient,
  qid: string,
  exceptId: string,
) {
  return (await row<{ n: number }>(
    "select count(*)::int as n from proposals where qid=$1 and id<>$2 and status=any($3)",
    [qid, exceptId, OPEN_STATUSES],
    cx,
  ))!.n;
}

/** An open retirement of the question, if there is one. */
export async function getOpenRetirement(qid: string, cx?: PoolClient) {
  return row<{ id: string }>(
    "select id from proposals where qid=$1 and retire and status=any($2) limit 1",
    [qid, OPEN_STATUSES],
    cx,
  );
}

type Retirement = {
  id: string;
  qid: string;
  authorId: string;
  authorName: string;
  baseSha: string;
  /** The question as published at `baseSha`. */
  body: Question;
  path: string;
  rationale: string;
  source: string;
  credit: CommitCredit | null;
  discussionId: string | null;
};

/** Submits a new retirement proposal for review. */
export async function insertRetirement(cx: PoolClient, r: Retirement) {
  await cx.query(
    "insert into proposals(id,qid,author_id,author_name,base_sha,base_body,body,path,rationale,source,status,credit,discussion_id,submitted,retire) values($1,$2,$3,$4,$5,$6,$6,$7,$8,$9,$10,$11,$12,now(),true)",
    [
      r.id,
      r.qid,
      r.authorId,
      r.authorName,
      r.baseSha,
      r.body,
      r.path,
      r.rationale,
      r.source,
      Submitted,
      r.credit,
      r.discussionId,
    ],
  );
}

/** Resubmits a retirement against the currently published question. */
export async function resubmitRetirement(
  cx: PoolClient,
  r: Pick<
    Retirement,
    "id" | "baseSha" | "body" | "path" | "rationale" | "source"
  >,
) {
  await cx.query(
    "update proposals set base_sha=$2,base_body=$3,body=$3,path=$4,rationale=$5,source=$6,status=$7,version=version+1,updated=now(),submitted=now() where id=$1 and retire",
    [r.id, r.baseSha, r.body, r.path, r.rationale, r.source, Submitted],
  );
}

/** Other open proposals for a question, oldest first. */
export async function listOtherOpenProposals(qid: string, exceptId: string) {
  return rows<{ id: string; status: string }>(
    "select id,status from proposals where qid=$1 and id<>$2 and status=any($3) order by created",
    [qid, exceptId, OPEN_STATUSES],
  );
}
