"use client";
import { useActionState, useState } from "react";
import { withdraw } from "./actions";

/**
 * Lets an author withdraw a public proposal or delete a private draft, after
 * a confirmation step.
 */
export function WithdrawButton({
  id,
  exit,
  version,
  back,
  compact,
}: {
  id: string;
  exit: "withdraw" | "delete";
  version?: number;
  /** Where to go after deleting the draft that the current page shows. */
  back?: "/proposals?view=mine";
  compact?: boolean;
}) {
  const [message, action, pending] = useActionState(withdraw, "");
  const [confirming, setConfirming] = useState(false);
  const del = exit === "delete";
  const label = del ? "Delete draft" : "Withdraw proposal";
  const size = compact ? " btn-sm" : "";
  if (!confirming)
    return (
      <button
        type="button"
        className={"btn btn-outline-danger" + size}
        onClick={() => setConfirming(true)}
      >
        {label}
      </button>
    );
  return (
    <form
      action={action}
      className="withdraw-confirm form-stack"
      aria-label={label}
    >
      <input type="hidden" name="id" value={id} />
      {version !== undefined && (
        <input type="hidden" name="version" value={version} />
      )}
      {back && <input type="hidden" name="back" value={back} />}
      <p className="mb-0" role="status">
        {del
          ? "Delete this draft permanently? It has never been public, and it cannot be recovered."
          : "Withdraw this proposal? Reviewers will no longer see it, its pull request will be closed, and it cannot be reopened."}
      </p>
      {!del && !compact && (
        <div>
          <label className="form-label" htmlFor={"withdraw-note-" + id}>
            Reason (optional, shown in the review history)
          </label>
          <textarea
            id={"withdraw-note-" + id}
            name="note"
            className="form-control"
            rows={2}
            maxLength={2000}
          />
        </div>
      )}
      <div className="actions">
        <button
          className={"btn btn-danger" + size}
          disabled={pending}
          autoFocus
        >
          {del ? "Yes, delete draft" : "Yes, withdraw"}
        </button>
        <button
          type="button"
          className={"btn btn-light" + size}
          disabled={pending}
          onClick={() => setConfirming(false)}
        >
          Cancel
        </button>
      </div>
      {message && (
        <p role="alert" className="alert alert-warning mb-0">
          {message}
        </p>
      )}
    </form>
  );
}
