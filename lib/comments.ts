// Rules for discussion comments, shared by the server actions and the UI.

/** The longest comment body, in characters. */
export const maxCommentLength = 8000;

type CommentState = {
  author_id: string;
  body: string;
  hidden: boolean;
  deleted: Date | null;
};

/** An error message for an invalid comment body, or "" when it is valid. */
export function checkCommentBody(text: string) {
  return !text || text.length > maxCommentLength
    ? "Write a comment of up to 8,000 characters."
    : "";
}

/** The text shown in place of a comment. Author deletion wins over hiding. */
export function commentText(c: CommentState) {
  if (c.deleted) return "Comment deleted.";
  if (c.hidden) return "Comment hidden by a maintainer.";
  return c.body;
}

/** Whether the user may delete the comment: only its author, once. */
export function canDeleteComment(
  c: CommentState,
  userId: string | null | undefined,
) {
  return !!userId && c.author_id === userId && !c.deleted;
}

/** Whether the user may edit the comment: its author, unless it is deleted or hidden. */
export function canEditComment(
  c: CommentState,
  userId: string | null | undefined,
) {
  return canDeleteComment(c, userId) && !c.hidden;
}
