import Link from "next/link";
import {
  comment,
  deleteComment,
  editComment,
  moderate,
} from "./discussion-actions";
import {
  canDeleteComment,
  canEditComment,
  commentText,
  maxCommentLength,
} from "@/lib/comments";
import { ProposalStatus } from "@/lib/proposals";
import type { CommentRow } from "@/lib/data/types";
const {
  Draft,
  Submitted,
  Approved,
  ChangesRequested,
  Published,
  Declined,
  Withdrawn,
} = ProposalStatus;
export function date(value: string | Date) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
/** Date and time in UTC, for edit stamps. */
export function dateTime(value: string | Date) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}
export function Status({ value }: { value: string }) {
  return (
    <span
      className={
        "status " +
        (value === Published || value === Approved
          ? "positive"
          : value === ChangesRequested
            ? "attention"
            : value === Declined
              ? "negative"
              : value === Draft || value === Withdrawn
                ? "draft"
                : "")
      }
    >
      {value}
    </span>
  );
}
export function Crumb({ children }: { children: React.ReactNode }) {
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      <Link href="/">Exams</Link>
      <span aria-hidden="true">/</span>
      {children}
    </nav>
  );
}
export { QuestionCard } from "./question-card";
/** Completed steps for statuses on the way to publication. */
const progressSteps: Partial<Record<string, number>> = {
  [Submitted]: 1,
  [Approved]: 2,
  [Published]: 3,
};
export function Progress({ status, note }: { status: string; note?: string }) {
  const done = progressSteps[status];
  if (!done) return null;
  return (
    <div className="progress-steps">
      <ol aria-label="Proposal progress">
        {["Sent for review", "Reviewer decision", "Published to bank"].map(
          (label, i) => (
            <li
              key={label}
              className={i < done ? "done" : i === done ? "current" : ""}
              aria-current={i === done ? "step" : undefined}
            >
              <span className="dot" aria-hidden="true">
                {i < done ? "✓" : i + 1}
              </span>
              {label}
              {i < done && <span className="visually-hidden"> (done)</span>}
            </li>
          ),
        )}
      </ol>
      {note && <p className="small-note muted mb-0">{note}</p>}
    </div>
  );
}
export function Discussion({
  items,
  qid,
  sha,
  pid,
  viewer,
}: {
  items: CommentRow[];
  qid?: string;
  sha?: string;
  pid?: string;
  viewer: { id: string; maintainer: boolean } | null;
}) {
  const url = pid
    ? "/proposals/" + pid
    : "/questions/" + qid + (sha ? "?rev=" + sha : "");
  return (
    <section id="discussion" className="section-block">
      <h2>Discussion</h2>
      {items.length === 0 && <p className="muted">No comments yet.</p>}
      {items.map((c) => (
        <article id={"comment-" + c.id} className="comment" key={c.id}>
          <div className="meta">
            <strong>{c.author_name}</strong>
            <span>{date(c.created)}</span>
            {c.edited && !c.deleted && (
              <span className="edited">
                edited{" "}
                <time dateTime={new Date(c.edited).toISOString()}>
                  {dateTime(c.edited)}
                </time>
              </span>
            )}
            {c.resolved && <Status value="Resolved" />}
            {c.sha && (
              <Link href={"/questions/" + qid + "?rev=" + c.sha}>
                Revision {c.sha.slice(0, 7)}
              </Link>
            )}
          </div>
          <p className={c.deleted || c.hidden ? "pre muted" : "pre"}>
            {commentText(c)}
          </p>
          <div className="inline-actions">
            {qid && !c.hidden && !c.deleted && (
              <Link href={"/editor?question=" + qid + "&discussion=" + c.id}>
                Suggest an edit from this comment
              </Link>
            )}
            {viewer?.maintainer && (
              <form action={moderate}>
                <input type="hidden" name="id" value={c.id} />
                <button className="link-button" name="action" value="resolve">
                  {c.resolved ? "Reopen" : "Resolve"}
                </button>
                {!c.deleted && (
                  <button className="link-button" name="action" value="hide">
                    {c.hidden ? "Restore" : "Hide"}
                  </button>
                )}
              </form>
            )}
            {canEditComment(c, viewer?.id) && (
              <details className="comment-edit">
                <summary className="link-button">Edit</summary>
                <form action={editComment}>
                  <input type="hidden" name="id" value={c.id} />
                  <label
                    className="visually-hidden"
                    htmlFor={"comment-edit-" + c.id}
                  >
                    Edit your comment
                  </label>
                  <textarea
                    id={"comment-edit-" + c.id}
                    name="text"
                    className="form-control"
                    maxLength={maxCommentLength}
                    rows={3}
                    defaultValue={c.body}
                    required
                  />
                  <button className="btn btn-outline-primary btn-sm mt-2">
                    Save edit
                  </button>
                </form>
              </details>
            )}
            {canDeleteComment(c, viewer?.id) && (
              <details className="comment-edit">
                <summary className="link-button">Delete</summary>
                <form action={deleteComment}>
                  <input type="hidden" name="id" value={c.id} />
                  <span className="muted me-2">
                    Delete this comment? Replies stay in place.
                  </span>
                  <button className="btn btn-outline-danger btn-sm">
                    Delete comment
                  </button>
                </form>
              </details>
            )}
          </div>
        </article>
      ))}
      {viewer ? (
        <form action={comment} className="mt-3">
          <input type="hidden" name="qid" value={qid || ""} />
          <input type="hidden" name="sha" value={sha || ""} />
          <input type="hidden" name="proposal" value={pid || ""} />
          <label className="form-label" htmlFor="comment">
            Add a comment
          </label>
          <textarea
            id="comment"
            name="text"
            className="form-control"
            maxLength={maxCommentLength}
            rows={3}
            required
          />
          <button className="btn btn-outline-primary mt-2">Post comment</button>
        </form>
      ) : (
        <Link
          className="btn btn-outline-primary"
          href={"/sign-in?next=" + encodeURIComponent(url + "#discussion")}
        >
          Sign in to comment
        </Link>
      )}
    </section>
  );
}
