"use client";
import { useActionState, useState } from "react";
import {
  proposeRetirement,
  reviseRetirement,
} from "@/app/proposals/retire-actions";

/**
 * Proposes retiring a published question, or (with `proposal`) resubmits the
 * author's retirement with a revised rationale.
 */
export function RetireForm({
  qid,
  proposal,
  rationale = "",
  source = "",
}: {
  qid?: string;
  proposal?: { id: string; version: number };
  rationale?: string;
  source?: string;
}) {
  const [message, action, pending] = useActionState(
    proposal ? reviseRetirement : proposeRetirement,
    "",
  );
  // Controlled, so a rejected submission keeps what the contributor wrote.
  const [reason, setReason] = useState(rationale),
    [reference, setReference] = useState(source);
  const prefix = proposal ? "revise-retire" : "retire";
  return (
    <form action={action} className="form-stack">
      {qid && <input type="hidden" name="qid" value={qid} />}
      {proposal && (
        <>
          <input type="hidden" name="id" value={proposal.id} />
          <input type="hidden" name="version" value={proposal.version} />
        </>
      )}
      <div>
        <label className="form-label" htmlFor={prefix + "-rationale"}>
          Reason for retirement
        </label>
        <textarea
          id={prefix + "-rationale"}
          name="rationale"
          className="form-control"
          rows={3}
          required
          maxLength={12000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-describedby={prefix + "-help"}
        />
        <p id={prefix + "-help"} className="small-note muted mt-1 mb-0">
          For example, a duplicate, a broken question, or one outside the exam
          objectives. A maintainer reviews the request before the question is
          removed from the bank.
        </p>
      </div>
      <div>
        <label className="form-label" htmlFor={prefix + "-source"}>
          Source reference (optional)
        </label>
        <input
          id={prefix + "-source"}
          name="source"
          type="url"
          className="form-control"
          maxLength={2000}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </div>
      <div className="actions">
        <button className="btn btn-outline-danger" disabled={pending}>
          {proposal ? "Resubmit retirement" : "Submit retirement for review"}
        </button>
      </div>
      {message && (
        <p role="alert" className="alert alert-warning">
          {message}
        </p>
      )}
    </form>
  );
}
