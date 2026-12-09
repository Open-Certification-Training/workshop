"use client";
import { useActionState } from "react";
import { setReviewerAccess } from "./actions";

export function ReviewerAccess({
  reviewers,
}: {
  reviewers: { id: string; name: string }[];
}) {
  const [message, action, pending] = useActionState(setReviewerAccess, "");
  return (
    <section className="section-block">
      <h2>Verified reviewers</h2>
      <p>Grant review access to a contributor with a verified email address.</p>
      <form action={action} className="form-stack">
        <label className="form-label" htmlFor="reviewer-email">
          Reviewer email
        </label>
        <input
          className="form-control"
          id="reviewer-email"
          type="email"
          name="email"
          required
        />
        <button
          disabled={pending}
          className="btn btn-primary"
          name="operation"
          value="grant"
        >
          Grant reviewer access
        </button>
      </form>
      {reviewers.length > 0 && (
        <ul className="list-group list-group-flush mt-3">
          {reviewers.map((r) => (
            <li
              key={r.id}
              className="list-group-item d-flex justify-content-between align-items-center gap-3"
            >
              <span className="text-break">{r.name}</span>
              <form action={action}>
                <input type="hidden" name="user_id" value={r.id} />
                <button
                  disabled={pending}
                  aria-label={"Remove reviewer access for " + r.name}
                  className="btn btn-light"
                  name="operation"
                  value="revoke"
                >
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="status" className="mt-3 mb-0">
          {message}
        </p>
      )}
    </section>
  );
}
