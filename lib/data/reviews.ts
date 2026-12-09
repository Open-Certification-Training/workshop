// Review history: submissions, reviewer decisions and automatic returns.
import type { PoolClient } from "pg";
import { rows } from "../db";
import type { ReviewRow } from "./types";

export async function listReviews(proposal: string) {
  return rows<ReviewRow>(
    "select * from reviews where proposal=$1 order by id",
    [proposal],
  );
}

export async function addReviewEvent(
  cx: PoolClient,
  e: {
    proposal: string;
    actor: string;
    event: string;
    note?: string;
    actorId?: string | null;
  },
) {
  await cx.query(
    "insert into reviews(proposal,actor,event,note,actor_id) values($1,$2,$3,$4,$5)",
    [e.proposal, e.actor, e.event, e.note ?? "", e.actorId ?? null],
  );
}
