// Pilot metrics: the first time each contributor reaches a stage, and
// historical bank entries the indexer could not match.
import type { PoolClient } from "pg";
import { pool, rows, type Queryable } from "../db";
import type { HistoryFlagRow } from "./types";

export type PilotStage = "Opened editor" | "Saved draft" | "Submitted proposal";

export async function recordPilotStage(
  uid: string,
  stage: PilotStage,
  cx: Queryable = pool,
) {
  await cx.query(
    "insert into pilot_activity(uid,stage) values($1,$2) on conflict do nothing",
    [uid, stage],
  );
}

/** Contributors per stage, in the order stages were first reached. */
export async function pilotStageCounts() {
  return rows<{ stage: string; n: string }>(
    "select stage,count(*) as n from pilot_activity group by stage order by min(first_at)",
  );
}

export async function listOpenHistoryFlags() {
  return rows<HistoryFlagRow>(
    "select * from history_flags where not resolved order by id",
  );
}

export async function resolveHistoryFlag(id: string) {
  await pool.query("update history_flags set resolved=true where id=$1", [id]);
}

export async function flagHistory(
  cx: PoolClient,
  sha: string,
  path: string,
  detail: string,
) {
  await cx.query(
    "insert into history_flags(sha,path,detail) values($1,$2,$3) on conflict do nothing",
    [sha, path, detail],
  );
}
