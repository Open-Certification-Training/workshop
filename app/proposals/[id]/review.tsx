"use client";
import { useActionState } from "react";
import { review } from "../actions";
import { ProposalStatus } from "@/lib/proposals";
export function ReviewForm({
  id,
  version,
  children,
}: {
  id: string;
  version: number;
  children?: React.ReactNode;
}) {
  const [message, action, pending] = useActionState(review, "");
  return (
    <form action={action} className="section-block form-stack">
      <h2>Review decision</h2>
      {children}
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <div>
        <label className="form-label" htmlFor="note">
          Review feedback
        </label>
        <textarea
          id="note"
          name="note"
          className="form-control"
          rows={3}
          aria-describedby="note-help"
        />
        <p id="note-help" className="small-note muted mt-1 mb-0">
          Required to request changes or decline.
        </p>
      </div>
      <div className="decisions">
        {[
          [ProposalStatus.Approved, "Approve"],
          [ProposalStatus.ChangesRequested, "Request changes"],
          [ProposalStatus.Declined, "Decline"],
        ].map(([val, label]) => (
          <button
            disabled={pending}
            key={val}
            className={
              "btn " +
              (val === ProposalStatus.Approved
                ? "btn-primary"
                : val === ProposalStatus.Declined
                  ? "btn-outline-danger"
                  : "btn-light")
            }
            name="decision"
            value={val}
          >
            {label}
          </button>
        ))}
      </div>
      {message && (
        <p role="alert" className="alert alert-warning">
          {message}
        </p>
      )}
    </form>
  );
}
