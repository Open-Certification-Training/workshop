// Proposal statuses, defined once. This module has no server imports, so
// client components and SQL callers share it. Pass the groupings to SQL as
// parameters, e.g. `status = any($1)`.

export const ProposalStatus = {
  Draft: "Draft",
  Submitted: "Submitted",
  Approved: "Approved",
  ChangesRequested: "Changes requested",
  Published: "Published",
  Declined: "Declined",
  Withdrawn: "Withdrawn",
} as const;
export type ProposalStatus =
  (typeof ProposalStatus)[keyof typeof ProposalStatus];

const {
  Draft,
  Submitted,
  Approved,
  ChangesRequested,
  Published,
  Declined,
  Withdrawn,
} = ProposalStatus;

/** Waiting on review, a revision or publication; counted as "in review". */
export const OPEN_STATUSES: readonly ProposalStatus[] = [
  Submitted,
  Approved,
  ChangesRequested,
];
/** The author can still revise the proposal in the editor. */
export const AUTHOR_EDITABLE_STATUSES: readonly ProposalStatus[] = [
  Draft,
  ChangesRequested,
  Submitted,
];
/** Finished: no further edits, credit changes or synchronization. */
export const CLOSED_STATUSES: readonly ProposalStatus[] = [
  Published,
  Declined,
  Withdrawn,
];
/** The author can withdraw the proposal while it is not yet merged. */
export const WITHDRAWABLE_STATUSES: readonly ProposalStatus[] = [
  Submitted,
  ChangesRequested,
  Approved,
];
/** The worker keeps the pull request in step with the proposal. */
export const PENDING_SYNC_STATUSES: readonly ProposalStatus[] = [
  Approved,
  Submitted,
];
/** Decisions a reviewer can record on a submitted proposal. */
export const REVIEW_DECISIONS: readonly ProposalStatus[] = [
  Approved,
  ChangesRequested,
  Declined,
];

export function statusIn(
  status: string,
  group: readonly ProposalStatus[],
): status is ProposalStatus {
  return (group as readonly string[]).includes(status);
}

/**
 * How the author can back out of a proposal: delete a private draft, withdraw
 * a public proposal that is not merged yet, or neither.
 */
export function authorExit(p: {
  status: string;
  merged_sha: string | null;
}): "delete" | "withdraw" | null {
  if (p.status === Draft) return "delete";
  if (!p.merged_sha && statusIn(p.status, WITHDRAWABLE_STATUSES))
    return "withdraw";
  return null;
}
