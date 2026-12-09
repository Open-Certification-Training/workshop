// Who may decide a submitted proposal. Pure, so it can be unit tested.

export type ReviewViewer = {
  id: string;
  maintainer: boolean;
  reviewer: boolean;
} | null;

/**
 * Why this viewer cannot decide the proposal, or "" when they can.
 * Reviewer access (maintainers have it) covers new questions and edits alike;
 * another person must decide a contributor's own proposal.
 */
export function reviewBlocker(viewer: ReviewViewer, authorId: string) {
  if (!viewer || !(viewer.maintainer || viewer.reviewer))
    return "Verified reviewer access is required.";
  if (viewer.id === authorId)
    return "Another reviewer must decide your own proposal.";
  return "";
}

export function canReviewProposal(viewer: ReviewViewer, authorId: string) {
  return reviewBlocker(viewer, authorId) === "";
}
