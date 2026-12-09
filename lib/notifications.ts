// Notification email: who receives it and what it says. Pure functions with
// no server imports; lib/data/notifications.ts loads the people and the
// worker's `notify` task sends one `email` job per recipient.
import { ProposalStatus } from "./proposals";
import type { Mail } from "./mail";

/** An event, as queued in the `notify` job's payload. */
export type NotificationEvent =
  /** A reviewer (or the worker, with no actor) decided a submitted proposal. */
  | {
      kind: "decision";
      proposal: string;
      decision: ProposalStatus;
      note: string;
      actorId: string | null;
      actorName: string;
    }
  /** The proposal's commit reached the default branch. */
  | { kind: "published"; proposal: string }
  /** The author submitted a proposal for review. */
  | { kind: "submitted"; proposal: string; actorId: string }
  /** Someone commented on a question's or a proposal's discussion. */
  | {
      kind: "comment";
      qid: string | null;
      proposal: string | null;
      actorId: string;
      actorName: string;
      body: string;
    };

/** A possible recipient: an account with a verified email address. */
export type Person = {
  id: string;
  name: string;
  email: string;
  optedOut: boolean;
};

/**
 * The people to email: each account once, never the actor, never someone
 * who opted out, and only accounts with an address.
 */
export function selectRecipients(
  candidates: readonly Person[],
  actorId: string | null,
): Person[] {
  const seen = new Set<string>();
  return candidates.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return p.id !== actorId && !p.optedOut && p.email.includes("@");
  });
}

/** Who reviews a submission: new questions go to reviewers and maintainers, edits to maintainers. */
export function submissionAudience(
  original: boolean,
  reviewers: readonly Person[],
  maintainers: readonly Person[],
): Person[] {
  return original ? [...maintainers, ...reviewers] : [...maintainers];
}

/** A comment goes to the proposal's author (if any) and earlier commenters. */
export function discussionAudience(
  proposalAuthor: Person | undefined,
  participants: readonly Person[],
): Person[] {
  return proposalAuthor ? [proposalAuthor, ...participants] : [...participants];
}

/** What a message refers to. */
export type Subject = {
  appUrl: string;
  /** Proposal ID, for proposal events. */
  proposal?: string;
  /** Question ID: the published question, or the commented question. */
  qid?: string;
  /** The question's text, shortened for the subject line. */
  questionText?: string;
  /** A correction (edit of a published question) rather than a new question. */
  correction?: boolean; /** The proposal's author, for comment events. */
  proposalAuthorId?: string;
};

const SIGNATURE =
  "\n\n—\nQuestion Workshop\nTo stop these emails, turn off activity email under Account settings: ";

/** Shortens text to one line of at most `max` characters. */
export function excerpt(text: string, max = 60) {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? line.slice(0, max - 1).trimEnd() + "…" : line;
}

/** Cuts text to at most `max` characters, keeping line breaks. */
export function clip(text: string, max: number) {
  const t = text.trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

function quoted(text: string) {
  return text
    .trim()
    .split("\n")
    .map((l) => "> " + l)
    .join("\n");
}

function title(s: Subject) {
  return s.questionText ? `“${excerpt(s.questionText)}”` : "your proposal";
}

function finish(to: string, subject: string, body: string, appUrl: string) {
  return { to, subject, text: body + SIGNATURE + appUrl + "/settings" };
}

/** The message for an event, addressed to `to`. */
export function buildMessage(
  event: NotificationEvent,
  s: Subject,
  to: Person,
): Mail {
  const proposalUrl = `${s.appUrl}/proposals/${s.proposal ?? ""}`;
  const what = s.correction ? "correction" : "new question";
  switch (event.kind) {
    case "decision": {
      const by = event.actorId ? event.actorName : "Question Workshop";
      const [subject, lead] =
        event.decision === ProposalStatus.Approved
          ? [
              "Approved: " + title(s),
              `${by} approved your ${what}. It will be published once the change reaches the question bank.`,
            ]
          : event.decision === ProposalStatus.Declined
            ? ["Declined: " + title(s), `${by} declined your ${what}.`]
            : [
                "Changes requested: " + title(s),
                `${by} requested changes to your ${what}. Revise it in the editor and submit it again.`,
              ];
      const feedback = event.note.trim()
        ? `\n\nFeedback:\n${quoted(event.note)}`
        : "";
      return finish(
        to.email,
        subject,
        `Hello ${to.name},\n\n${lead}${feedback}\n\nView the proposal: ${proposalUrl}`,
        s.appUrl,
      );
    }
    case "published":
      return finish(
        to.email,
        "Published: " + title(s),
        `Hello ${to.name},\n\nYour ${what} is now published in the question bank. Thank you for contributing.\n\nView the published question: ${s.appUrl}/questions/${s.qid}\nView the proposal: ${proposalUrl}`,
        s.appUrl,
      );
    case "submitted":
      return finish(
        to.email,
        (s.correction ? "Correction to review: " : "New question to review: ") +
          (s.questionText ? `“${excerpt(s.questionText)}”` : "untitled"),
        `Hello ${to.name},\n\nA ${what} was submitted for review.\n\nReview it: ${proposalUrl}` +
          (s.correction ? "" : `\nReview queue: ${s.appUrl}/review-queue`),
        s.appUrl,
      );
    case "comment": {
      const url = event.proposal
        ? `${s.appUrl}/proposals/${event.proposal}`
        : `${s.appUrl}/questions/${event.qid}`;
      const where = !event.proposal
        ? "a question discussion you took part in"
        : to.id === s.proposalAuthorId
          ? "your proposal"
          : "a proposal discussion you took part in";
      return finish(
        to.email,
        "New comment on " +
          (s.questionText ? `“${excerpt(s.questionText)}”` : "a discussion"),
        `Hello ${to.name},\n\n${event.actorName} commented on ${where}:\n\n${quoted(clip(event.body, 1000))}\n\nReply in the discussion: ${url}`,
        s.appUrl,
      );
    }
  }
}
