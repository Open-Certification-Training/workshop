// Proposals: reads for pages, and the writes made by actions and the worker.
import type { PoolClient } from "pg";
import { row, rows, pool, type Queryable } from "../db";
import type { Question } from "../questions";
import {
  ProposalStatus,
  CLOSED_STATUSES,
  OPEN_STATUSES,
  PENDING_SYNC_STATUSES,
} from "../proposals";
import type { CheckSummary, CommitCredit, ProposalRow } from "./types";
import { enqueueNotification } from "./notifications";

const { Draft, Submitted, Approved, ChangesRequested, Published, Withdrawn } =
  ProposalStatus;

// ── Single proposals ─────────────────────────────────────────────────────────

/** Reads a proposal without locking it. */
export async function getProposal(id: string, cx: Queryable = pool) {
  return row<ProposalRow>("select * from proposals where id=$1", [id], cx);
}

/** Locks a proposal for the rest of the transaction. */
export async function lockProposal(cx: PoolClient, id: string) {
  return row<ProposalRow>(
    "select * from proposals where id=$1 for update",
    [id],
    cx,
  );
}

/** Locks a proposal only if `authorId` wrote it. */
export async function lockAuthorProposal(
  cx: PoolClient,
  id: string,
  authorId: string,
) {
  return row<ProposalRow>(
    "select * from proposals where id=$1 and author_id=$2 for update",
    [id, authorId],
    cx,
  );
}

export async function getAuthorProposal(id: string, authorId: string) {
  return row<ProposalRow>(
    "select * from proposals where id=$1 and author_id=$2",
    [id, authorId],
  );
}

/** A proposal the viewer may see: any non-draft, or the viewer's own draft. */
export async function getVisibleProposal(id: string, viewerId: string) {
  return row<ProposalRow>(
    "select * from proposals where id=$1 and (status<>$3 or author_id=$2)",
    [id, viewerId, Draft],
  );
}

/** True when the proposal exists and is not a draft. */
export async function isPublicProposal(id: string) {
  return (
    (
      await rows("select 1 from proposals where id=$1 and status<>$2", [
        id,
        Draft,
      ])
    ).length > 0
  );
}

/** Author, question and pushed head of a proposal, read by the indexer. */
export async function getProposalHead(cx: PoolClient, id: string) {
  return row<Pick<ProposalRow, "author_name" | "qid" | "head">>(
    "select author_name,qid,head from proposals where id=$1",
    [id],
    cx,
  );
}

// ── Lists and counts ─────────────────────────────────────────────────────────

export type ProposalView = "all" | "review" | "mine";

/** The proposals list. Drafts appear only to their author. */
export async function listProposals(viewerId: string, view: string) {
  return rows<ProposalRow>(
    "select * from proposals where (status<>$3 or author_id=$1) and ($2<>'mine' or author_id=$1) and ($2<>'review' or status=$4) order by updated desc",
    [viewerId, view, Draft, Submitted],
  );
}

/** Counts for each tab of the proposals list. */
export async function countProposalViews(viewerId: string) {
  return (
    await rows<Record<ProposalView, string>>(
      "select count(*) as all,count(*) filter(where status=$3) as review,count(*) filter(where author_id=$1) as mine from proposals where status<>$2 or author_id=$1",
      [viewerId, Draft, Submitted],
    )
  )[0];
}

/** Non-draft proposals for a question, newest first. */
export async function listQuestionProposals(qid: string) {
  return rows<
    Pick<ProposalRow, "id" | "status" | "body" | "merged_sha" | "retire">
  >(
    "select id,status,body,merged_sha,retire from proposals where qid=$1 and status<>$2 order by created desc",
    [qid, Draft],
  );
}

/** The author's five most recently updated unfinished proposals. */
export async function listWorkInProgress(authorId: string) {
  return rows<
    Pick<
      ProposalRow,
      "id" | "status" | "path" | "base_sha" | "updated" | "merged_sha"
    > & {
      text: string | null;
    }
  >(
    `select id, status, path, base_sha, updated, merged_sha,
            body->>'questionText' as text
     from proposals
     where author_id=$1 and status <> all($2)
     order by updated desc limit 5`,
    [authorId, CLOSED_STATUSES],
  );
}

/** Open proposals per exam. */
export async function countOpenProposalsByExam() {
  return rows<{ exam: string; n: number }>(
    `select split_part(path,'/',1) as exam, count(*)::int as n
     from proposals
     where status = any($1) group by 1`,
    [OPEN_STATUSES],
  );
}

/** Open proposals per question, for the given questions. */
export async function countOpenProposals(qids: string[]) {
  return new Map(
    (
      await rows<{ qid: string; n: string }>(
        "select qid,count(*) as n from proposals where qid=any($1) and status=any($2) group by qid",
        [qids, OPEN_STATUSES],
      )
    ).map((r) => [r.qid, Number(r.n)]),
  );
}

/** Review queue filter: new questions, corrections to existing ones, or both. */
export type ReviewKind = "new" | "edit";

const pendingReviews =
  "from proposals where status=$2 and author_id<>$1" +
  " and ($3::text is null or (base_sha is null)=($3::text='new'))";

/** Proposals by other authors awaiting a verified reviewer. */
export async function countPendingReviews(
  reviewerId: string,
  kind: ReviewKind | null = null,
) {
  return (await row<{ n: number }>(
    "select count(*)::int as n " + pendingReviews,
    [reviewerId, Submitted, kind],
  ))!.n;
}

/** The review queue of new questions and corrections, oldest submission first. */
export async function listPendingReviews(
  reviewerId: string,
  kind: ReviewKind | null = null,
) {
  return rows<{
    id: string;
    prompt: string;
    author_name: string;
    path: string;
    submitted_at: Date;
    is_new: boolean;
  }>(
    `select id, body->>'questionText' as prompt, author_name, path,
            coalesce(submitted,created) as submitted_at,
            base_sha is null as is_new
     ${pendingReviews}
     order by submitted_at,id`,
    [reviewerId, Submitted, kind],
  );
}

/** Proposals the worker should synchronize with GitHub. */
export async function listProposalsToSync() {
  return (
    await rows<{ id: string }>(
      "select id from proposals where status=any($1) or (pr is not null and status=$2)",
      [PENDING_SYNC_STATUSES, ChangesRequested],
    )
  ).map((r) => r.id);
}

/** Outcomes of each author's first submitted proposal. */
export async function firstProposalOutcomes() {
  return row<{ submitted: string; published: string; unassisted: string }>(
    "with firsts as (select distinct on(author_id) * from proposals where submitted is not null order by author_id,created) select count(*) as submitted,count(*) filter(where status=$1) as published,count(*) filter(where status=$1 and needed_git_help=false) as unassisted from firsts",
    [Published],
  );
}

export type Standing = {
  author_id: string;
  display_name: string;
  rank: number;
  total: number;
  originals: number;
};

/** All-time published contributions per author, ranked. */
export async function contributorStandings() {
  return rows<Standing>(
    `
    with totals as (
      select author_id, count(*)::int as total,
             (count(*) filter (where base_sha is null))::int as originals,
             (array_agg(author_name order by created desc, id desc))[1] as last_name
      from proposals
      where status = $1
      group by author_id
    )
    select t.author_id, coalesce(nullif(u.name, ''), t.last_name) as display_name,
           (rank() over (order by t.total desc))::int as rank, t.total, t.originals
    from totals t left join "user" u on u.id = t.author_id
    order by t.total desc, display_name, t.author_id
  `,
    [Published],
  );
}

// ── Writes from the contributor and reviewer actions ────────────────────────

type ProposalContent = {
  id: string;
  body: Question;
  baseSha: string | null;
  baseBody: Question | undefined;
  path: string;
  rationale: string;
  source: string;
  status: ProposalStatus;
  credit: CommitCredit | null;
};

/** Stores a revision of an existing proposal; stamps `submitted` on submission. */
export async function updateProposalContent(
  cx: PoolClient,
  p: ProposalContent,
) {
  await cx.query(
    "update proposals set body=$2,base_sha=$3,base_body=$4,path=$5,rationale=$6,source=$7,status=$8,credit=$9,version=version+1,updated=now(),submitted=case when $8=$10 then now() else submitted end where id=$1",
    [
      p.id,
      p.body,
      p.baseSha,
      p.baseBody,
      p.path,
      p.rationale,
      p.source,
      p.status,
      p.credit,
      Submitted,
    ],
  );
}

export async function insertProposal(
  cx: PoolClient,
  p: ProposalContent & {
    qid: string;
    authorId: string;
    authorName: string;
    discussionId: string | null;
  },
) {
  await cx.query(
    "insert into proposals(id,qid,author_id,author_name,base_sha,base_body,body,path,rationale,source,status,credit,discussion_id,submitted) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,case when $11=$14 then now() end)",
    [
      p.id,
      p.qid,
      p.authorId,
      p.authorName,
      p.baseSha,
      p.baseBody,
      p.body,
      p.path,
      p.rationale,
      p.source,
      p.status,
      p.credit,
      p.discussionId,
      Submitted,
    ],
  );
}

export async function setNeededGitHelp(
  cx: PoolClient,
  id: string,
  help: boolean | null,
) {
  await cx.query("update proposals set needed_git_help=$2 where id=$1", [
    id,
    help,
  ]);
}

/** Changes commit credit. An approved proposal returns to review. */
export async function setProposalCredit(
  cx: PoolClient,
  id: string,
  credit: CommitCredit | null,
) {
  await cx.query(
    "update proposals set credit=$2,version=version+1,status=case when status=$3 then $4 else status end where id=$1",
    [id, credit, Approved, Submitted],
  );
}

export async function recordDecision(
  cx: PoolClient,
  id: string,
  decision: ProposalStatus,
) {
  await cx.query(
    "update proposals set status=$2,reviewed=now(),updated=now(),version=version+1 where id=$1",
    [id, decision],
  );
}

/** Closes a proposal at its author's request. */
export async function withdrawProposal(cx: PoolClient, id: string) {
  await cx.query(
    "update proposals set status=$2,updated=now(),version=version+1 where id=$1",
    [id, Withdrawn],
  );
}

/** Removes a private draft and anything attached to it. */
export async function deleteDraftProposal(cx: PoolClient, id: string) {
  await cx.query("delete from reviews where proposal=$1", [id]);
  await cx.query("delete from comments where proposal=$1", [id]);
  await cx.query("delete from proposals where id=$1 and status=$2", [
    id,
    Draft,
  ]);
}

// ── Writes from synchronization and indexing ────────────────────────────────

export async function markProposalPublished(
  cx: PoolClient,
  id: string,
  mergedSha: string,
) {
  const { rows: changed } = await cx.query<{ was: string }>(
    "with prior as (select status from proposals where id=$1 for update) update proposals p set status=$3,merged_sha=$2,updated=now() from prior where p.id=$1 returning prior.status as was",
    [id, mergedSha, Published],
  );
  // Indexing can record the same merge again; the author hears about it once.
  if (changed[0] && changed[0].was !== Published)
    await enqueueNotification(cx, { kind: "published", proposal: id });
}

/** Sends a proposal back to its author after the published question changed. */
export async function requestProposalChanges(cx: PoolClient, id: string) {
  await cx.query(
    "update proposals set status=$2,version=version+1,updated=now() where id=$1",
    [id, ChangesRequested],
  );
}

/** Gives a new question the ID of the bank position it is added at. */
export async function renameProposalQuestion(
  cx: PoolClient,
  id: string,
  qid: string,
) {
  await cx.query(
    "update proposals set qid=$2,body=jsonb_set(body,'{id}',to_jsonb($2::text)) where id=$1",
    [id, qid],
  );
}

export async function setPullRequest(
  cx: PoolClient,
  id: string,
  pr: number,
  url: string,
) {
  await cx.query("update proposals set pr=$2,pr_url=$3 where id=$1", [
    id,
    pr,
    url,
  ]);
}

export async function setProposalHead(
  cx: PoolClient,
  id: string,
  head: string,
) {
  await cx.query("update proposals set head=$2 where id=$1", [id, head]);
}

export async function setProposalChecks(
  cx: PoolClient,
  id: string,
  checks: CheckSummary[],
) {
  await cx.query("update proposals set checks=$2::jsonb where id=$1", [
    id,
    JSON.stringify(checks),
  ]);
}

export async function setMergedSha(cx: PoolClient, id: string, sha: string) {
  await cx.query("update proposals set merged_sha=$2 where id=$1", [id, sha]);
}

export async function setSyncError(id: string, message: string) {
  await pool.query("update proposals set sync_error=$2 where id=$1", [
    id,
    message,
  ]);
}

export async function clearSyncError(id: string, cx: Queryable = pool) {
  await cx.query(
    "update proposals set sync_error=null where id=$1 and sync_error is not null",
    [id],
  );
}
