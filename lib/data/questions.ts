// The published index: questions, their revisions and the indexed head.
import type { PoolClient } from "pg";
import { row, rows, type Queryable } from "../db";
import type { Question } from "../questions";
import type { QuestionRow, RevisionRow } from "./types";

/** A question's folder: its path without the file name. */
const folderOf = "regexp_replace(path,'/[^/]+$','')";

export async function getQuestion(qid: string, cx?: Queryable) {
  return row<QuestionRow>("select * from questions where qid=$1", [qid], cx);
}

/** Folders that hold at least one published question, sorted. */
export async function listQuestionFolders() {
  return (
    await rows<{ folder: string }>(
      `select distinct ${folderOf} as folder from questions where not retired order by 1`,
    )
  ).map((r) => r.folder);
}

export async function folderHasQuestions(folder: string, cx?: Queryable) {
  return (
    (
      await rows(
        `select 1 from questions where ${folderOf}=$1 limit 1`,
        [folder],
        cx,
      )
    ).length > 0
  );
}

/** IDs of the published questions in a folder, in bank order. */
export async function listFolderQuestionIds(folder: string) {
  return (
    await rows<{ qid: string }>(
      `select qid from questions where not retired and ${folderOf}=$1 order by path,qid`,
      [folder],
    )
  ).map((r) => r.qid);
}

/** Published question counts per exam and domain. */
export async function countQuestionsByDomain() {
  return rows<{ exam: string; domain: string; n: number }>(`
    select split_part(path,'/',1) as exam, split_part(path,'/',3) as domain,
      count(*)::int as n
    from questions where not retired group by 1,2 order by 1,2`);
}

export type QuestionScope = {
  exam: string;
  lang: string;
  domain: string;
  objective: string;
  query: string;
};

/** Published questions in a scope; empty scope fields match everything. */
export async function searchQuestions(s: QuestionScope) {
  return rows<Pick<QuestionRow, "qid" | "body" | "path" | "sha">>(
    `select qid,body,path,sha from questions where not retired
    and ($1='' or split_part(path,'/',1)=$1) and ($2='' or split_part(path,'/',2)=$2)
    and ($3='' or split_part(path,'/',3)=$3) and ($4='' or split_part(path,'/',4)=$4)
    and ($5='' or to_tsvector('simple',body->>'questionText') @@ plainto_tsquery('simple',$5)
    or strpos(lower(body->>'questionText'),lower($5))>0) order by path,qid`,
    [s.exam, s.lang, s.domain, s.objective, s.query],
  );
}

export async function upsertQuestion(
  cx: PoolClient,
  q: {
    qid: string;
    path: string;
    body: Question;
    sha: string;
    retired: boolean;
  },
) {
  await cx.query(
    "insert into questions(qid,path,body,sha,retired) values($1,$2,$3,$4,$5) on conflict(qid) do update set path=excluded.path,body=excluded.body,sha=excluded.sha,retired=excluded.retired",
    [q.qid, q.path, q.body, q.sha, q.retired],
  );
}

/** Revisions of a question, newest first. */
export async function listRevisions(qid: string) {
  return rows<RevisionRow>(
    "select * from revisions where qid=$1 order by seq desc",
    [qid],
  );
}

export async function revisionExists(qid: string, sha: string) {
  return (
    (await rows("select 1 from revisions where qid=$1 and sha=$2", [qid, sha]))
      .length > 0
  );
}

/** A revision that still has content (not a retirement). */
export async function getPublishedRevision(
  qid: string,
  sha: string,
  cx?: Queryable,
) {
  return row<RevisionRow & { body: Question }>(
    "select * from revisions where qid=$1 and sha=$2 and body is not null",
    [qid, sha],
    cx,
  );
}

export async function insertRevision(
  cx: PoolClient,
  r: Omit<RevisionRow, "seq" | "at"> & { at: string },
) {
  await cx.query(
    "insert into revisions(qid,sha,path,body,author,at,changes) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing",
    [r.qid, r.sha, r.path, r.body, r.author, r.at, r.changes],
  );
}

/** Serializes indexing runs until the transaction ends. */
export async function lockIndex(cx: PoolClient) {
  await cx.query("select pg_advisory_xact_lock(8273601)");
}

/** The default-branch commit the index was last built from. */
export async function getIndexedHead(cx: PoolClient) {
  return (
    await rows<{ value: string }>(
      "select value from bank_state where key='head'",
      [],
      cx,
    )
  )[0]?.value;
}

export async function setIndexedHead(cx: PoolClient, head: string) {
  await cx.query(
    "insert into bank_state values('head',$1) on conflict(key) do update set value=excluded.value",
    [head],
  );
}
