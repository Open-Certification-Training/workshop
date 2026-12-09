"use server";
import { revalidatePath } from "next/cache";
import {
  deleteOwnComment,
  editOwnComment,
  insertComment,
  toggleComment,
} from "@/lib/data/comments";
import { checkCommentBody } from "@/lib/comments";
import { isPublicProposal } from "@/lib/data/proposals";
import { revisionExists } from "@/lib/data/questions";
import { resolveHistoryFlag } from "@/lib/data/activity";
import { contributor, signed, str } from "@/lib/actions";
import { enqueueNotification } from "@/lib/data/notifications";
import { pool } from "@/lib/db";
export async function comment(f: FormData) {
  const u = await contributor(),
    text = str(f, "text"),
    qid = str(f, "qid"),
    sha = str(f, "sha"),
    pid = str(f, "proposal");
  const invalid = checkCommentBody(text);
  if (invalid) throw Error(invalid);
  if (pid) {
    if (!(await isPublicProposal(pid))) throw Error("Proposal unavailable.");
  } else if (!(await revisionExists(qid, sha)))
    throw Error("Revision unavailable.");
  await insertComment({
    qid: qid || null,
    sha: sha || null,
    proposal: pid || null,
    authorId: u.id,
    authorName: u.name,
    body: text,
  });
  await enqueueNotification(pool, {
    kind: "comment",
    qid: qid || null,
    proposal: pid || null,
    actorId: u.id,
    actorName: u.name,
    body: text,
  });
  revalidatePath(pid ? "/proposals/" + pid : "/questions/" + qid);
}
export async function moderate(f: FormData) {
  const u = await signed();
  if (!u.maintainer) throw Error("Maintainer access required.");
  const action = str(f, "action");
  if (action === "flag") {
    await resolveHistoryFlag(str(f, "id"));
    revalidatePath("/proposals");
    return;
  }
  if (!["resolve", "hide"].includes(action)) throw Error("Invalid action.");
  const c = (await toggleComment(
    str(f, "id"),
    action === "resolve" ? "resolved" : "hidden",
  ))!;
  revalidatePath(
    c.proposal ? "/proposals/" + c.proposal : "/questions/" + c.qid,
  );
}
function commentId(f: FormData) {
  const id = str(f, "id");
  if (!/^\d+$/.test(id)) throw Error("Comment unavailable.");
  return id;
}
/** Edits the signed-in user's own comment. */
export async function editComment(f: FormData) {
  const u = await signed(),
    text = str(f, "text");
  const invalid = checkCommentBody(text);
  if (invalid) throw Error(invalid);
  const c = await editOwnComment(commentId(f), u.id, text);
  if (!c) throw Error("You can only edit your own visible comments.");
  revalidatePath(
    c.proposal ? "/proposals/" + c.proposal : "/questions/" + c.qid,
  );
}
/** Soft-deletes the signed-in user's own comment. */
export async function deleteComment(f: FormData) {
  const u = await signed();
  const c = await deleteOwnComment(commentId(f), u.id);
  if (!c) throw Error("You can only delete your own comments.");
  revalidatePath(
    c.proposal ? "/proposals/" + c.proposal : "/questions/" + c.qid,
  );
}
