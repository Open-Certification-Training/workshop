// Notification email: queueing events, loading recipients and the opt-out.
import { pool, row, rows, type Queryable } from "../db";
import { env } from "../env";
import {
  buildMessage,
  discussionAudience,
  selectRecipients,
  submissionAudience,
  type NotificationEvent,
  type Person,
  type Subject,
} from "../notifications";
import type { Mail } from "../mail";
import type { Question } from "../questions";

/**
 * Queues an event for the worker's `notify` task. Pass the transaction that
 * records the event, so the email goes out only if it commits.
 */
export async function enqueueNotification(
  cx: Queryable,
  event: NotificationEvent,
) {
  // No job key: every event is its own job, outside the serialized bank queue.
  await cx.query("select graphile_worker.add_job('notify',$1::json)", [
    JSON.stringify(event),
  ]);
}

// ── Opt-out ──────────────────────────────────────────────────────────────────

export async function emailNotificationsEnabled(userId: string) {
  return !(await row("select 1 from notification_opt_outs where user_id=$1", [
    userId,
  ]));
}

export async function setEmailNotifications(userId: string, on: boolean) {
  await pool.query(
    on
      ? "delete from notification_opt_outs where user_id=$1"
      : "insert into notification_opt_outs(user_id) values($1) on conflict do nothing",
    [userId],
  );
}

// ── Recipients ───────────────────────────────────────────────────────────────

const PERSON =
  'select u.id,u.name,u.email,(o.user_id is not null) as "optedOut" from "user" u left join notification_opt_outs o on o.user_id=u.id where u."emailVerified"';

async function people(where: string, args: unknown[]) {
  return rows<Person>(`${PERSON} and ${where} order by u.id`, args);
}

const maintainers = () =>
  people("lower(u.email)=any($1)", [env.maintainerEmails]);
const reviewers = () =>
  people("u.id in (select user_id from verified_reviewers)", []);
const person = async (id: string) => (await people("u.id=$1", [id]))[0];

/** Everyone who commented in a discussion, not counting hidden comments. */
function participants(e: Extract<NotificationEvent, { kind: "comment" }>) {
  return e.proposal
    ? people(
        "u.id in (select author_id from comments where proposal=$1 and not hidden)",
        [e.proposal],
      )
    : people(
        "u.id in (select author_id from comments where qid=$1 and proposal is null and not hidden)",
        [e.qid],
      );
}

type ProposalFacts = {
  qid: string;
  author_id: string;
  base_sha: string | null;
  body: Question;
};

async function proposalFacts(id: string) {
  return row<ProposalFacts>(
    "select qid,author_id,base_sha,body from proposals where id=$1",
    [id],
  );
}

/** Resolves an event to one message per recipient. */
export async function notificationMessages(
  event: NotificationEvent,
): Promise<Mail[]> {
  const appUrl = env.appUrl ?? "";
  let subject: Subject;
  let candidates: Person[];
  let actorId: string | null;
  if (event.kind === "comment") {
    const p = event.proposal ? await proposalFacts(event.proposal) : undefined;
    const q = p
      ? p.body
      : (
          await row<{ body: Question }>(
            "select body from questions where qid=$1",
            [event.qid],
          )
        )?.body;
    subject = {
      appUrl,
      proposal: event.proposal ?? undefined,
      qid: event.qid ?? undefined,
      questionText: q?.questionText,
      proposalAuthorId: p?.author_id,
    };
    candidates = discussionAudience(
      p && (await person(p.author_id)),
      await participants(event),
    );
    actorId = event.actorId;
  } else {
    const p = await proposalFacts(event.proposal);
    if (!p) return [];
    subject = {
      appUrl,
      proposal: event.proposal,
      qid: p.qid,
      questionText: p.body.questionText,
      correction: p.base_sha !== null,
    };
    if (event.kind === "submitted") {
      candidates = submissionAudience(
        p.base_sha === null,
        await reviewers(),
        await maintainers(),
      );
      actorId = event.actorId;
    } else {
      const author = await person(p.author_id);
      candidates = author ? [author] : [];
      actorId = event.kind === "decision" ? event.actorId : null;
    }
  }
  return selectRecipients(candidates, actorId).map((to) =>
    buildMessage(event, subject, to),
  );
}
