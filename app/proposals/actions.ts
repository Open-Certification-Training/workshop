"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasReviewerGrant, reviewBlocker } from "@/lib/data/reviewers";
import { transaction, enqueue } from "@/lib/db";
import {
  deleteDraftProposal,
  insertProposal,
  lockAuthorProposal,
  lockProposal,
  recordDecision,
  setNeededGitHelp,
  setProposalCredit,
  updateProposalContent,
  withdrawProposal,
} from "@/lib/data/proposals";
import {
  folderHasQuestions,
  getPublishedRevision,
  getQuestion,
} from "@/lib/data/questions";
import { visibleCommentExists } from "@/lib/data/comments";
import { getCreditProfile } from "@/lib/data/credit";
import { addReviewEvent } from "@/lib/data/reviews";
import { enqueueNotification } from "@/lib/data/notifications";
import { recordPilotStage } from "@/lib/data/activity";
import {
  AUTHOR_EDITABLE_STATUSES,
  authorExit,
  CLOSED_STATUSES,
  PENDING_SYNC_STATUSES,
  ProposalStatus,
  REVIEW_DECISIONS,
  statusIn,
} from "@/lib/proposals";
import { uuidPattern, mergeQuestion, describeChanges } from "@/lib/questions";
import { checkQuestion, parseQuestionBody } from "@/lib/validate";
import { contributor, signed, str } from "@/lib/actions";
import { countOtherOpenProposals } from "@/lib/data/retirements";
import { retirementConflicts } from "@/lib/retire";
export async function updateCredit(f: FormData) {
  const u = await signed(),
    id = str(f, "id"),
    on = f.get("on") === "yes";
  await transaction(async (cx) => {
    const p = await lockAuthorProposal(cx, id, u.id);
    if (!p || p.merged_sha || statusIn(p.status, CLOSED_STATUSES))
      throw Error("This proposal is closed.");
    const c = await getCreditProfile(u.id, cx);
    if (on && !c?.selected)
      throw Error("Choose a credit address in settings first.");
    await setProposalCredit(
      cx,
      id,
      on ? { name: c!.login, email: c!.selected! } : null,
    );
    if (statusIn(p.status, PENDING_SYNC_STATUSES))
      await enqueue(cx, "proposal", { id });
  });
  revalidatePath("/proposals/" + id);
  revalidatePath("/review-queue");
}
export async function saveProposal(_: string, f: FormData) {
  const u = await contributor("/editor"),
    id = str(f, "id"),
    version = Number(str(f, "version")),
    qid = str(f, "qid"),
    intent = str(f, "intent");
  const rationale = str(f, "rationale"),
    source = str(f, "source"),
    baseSha = str(f, "base"),
    folder = str(f, "folder");
  if (!uuidPattern.test(id) || !uuidPattern.test(qid))
    return "Invalid question or proposal ID.";
  const parsed = parseQuestionBody(str(f, "body"), qid);
  if (parsed.error !== undefined) return parsed.error;
  const body = parsed.body;
  const submit = intent === "submit";
  if (submit) {
    const error = checkQuestion(body);
    if (error) return error;
    if (!rationale) return "Explain your proposed change before submitting.";
  }
  if (rationale.length > 12000 || source.length > 2000)
    return "Please shorten the rationale or source.";
  if (source && !/^https?:\/\//i.test(source))
    return "Use a full http or https URL for the source.";
  try {
    await transaction(async (cx) => {
      const old = await lockProposal(cx, id);
      if (
        old &&
        (old.author_id !== u.id ||
          old.retire ||
          old.version !== version ||
          !statusIn(old.status, AUTHOR_EDITABLE_STATUSES))
      )
        throw Error(
          "The proposal changed. Reload to see the latest version before saving.",
        );
      if (!old && version !== 0) throw Error("Proposal no longer available.");
      const existing = await getQuestion(qid, cx);
      const base = baseSha
        ? await getPublishedRevision(qid, baseSha, cx)
        : null;
      if (baseSha && !base) throw Error("Original revision unavailable.");
      if (old && old.qid !== qid) throw Error("Question identity changed.");
      if (existing && (!base || existing.retired))
        throw Error("This question was retired or its identity changed.");
      if (submit && base && !describeChanges(base.body, body).length)
        throw Error("Make a change before submitting.");
      if (
        submit &&
        existing &&
        base &&
        mergeQuestion(base.body, body, existing.body).conflicts.length
      )
        throw Error(
          "The published question changed in a field you edited. Reload and reconcile your draft before submitting.",
        );
      const path = existing?.path || folder + "/Question-" + qid + ".json";
      if (!existing && !(await folderHasQuestions(folder, cx)))
        throw Error("Choose an existing objective.");
      const discussionId = str(f, "discussion");
      if (discussionId && !(await visibleCommentExists(discussionId, qid, cx)))
        throw Error("Discussion unavailable.");
      const c = await getCreditProfile(u.id, cx);
      const credit =
        old && old.status !== ProposalStatus.Draft
          ? old.credit
          : c?.selected
            ? { name: c.login, email: c.selected }
            : null;
      const status = submit
        ? ProposalStatus.Submitted
        : old && old.status !== ProposalStatus.Draft
          ? old.status
          : ProposalStatus.Draft;
      if (!submit && old && old.status !== ProposalStatus.Draft)
        throw Error("Submit the revision to update this public proposal.");
      const content = {
        id,
        body,
        baseSha: baseSha || null,
        baseBody: base?.body,
        path,
        rationale,
        source,
        status,
        credit,
      };
      if (old) await updateProposalContent(cx, content);
      else
        await insertProposal(cx, {
          ...content,
          qid,
          authorId: u.id,
          authorName: u.name,
          discussionId: discussionId || null,
        });
      const help = str(f, "pilot_help");
      await setNeededGitHelp(
        cx,
        id,
        help === "yes" ? true : help === "no" ? false : null,
      );
      await recordPilotStage(
        u.id,
        submit ? "Submitted proposal" : "Saved draft",
        cx,
      );
      if (submit) {
        await addReviewEvent(cx, {
          proposal: id,
          actor: u.name,
          event: "Submitted for review",
        });
        await enqueue(cx, "proposal", { id });
        // Revising a proposal already in review does not notify again.
        if (old?.status !== ProposalStatus.Submitted)
          await enqueueNotification(cx, {
            kind: "submitted",
            proposal: id,
            actorId: u.id,
          });
      }
    });
  } catch (e) {
    return e instanceof Error ? e.message : "Could not save.";
  }
  if (submit) revalidatePath("/review-queue");
  return "/proposals/" + id;
}
export async function review(_: string, f: FormData) {
  const u = await signed();
  if (!u.reviewer) return "Verified reviewer access is required.";
  const id = str(f, "id"),
    decision = str(f, "decision"),
    note = str(f, "note");
  if (!statusIn(decision, REVIEW_DECISIONS)) return "Choose a decision.";
  if (decision !== ProposalStatus.Approved && !note)
    return "Give the contributor a reason.";
  try {
    await transaction(async (cx) => {
      const p = await lockProposal(cx, id);
      if (
        !p ||
        p.status !== ProposalStatus.Submitted ||
        p.version !== Number(str(f, "version"))
      )
        throw Error("The proposal changed. Reload before reviewing.");
      const blocked = reviewBlocker(u, p.author_id);
      if (blocked) throw Error(blocked);
      if (!u.maintainer && !(await hasReviewerGrant(u.id, cx)))
        throw Error("Verified reviewer access is required.");
      const q = await getQuestion(p.qid, cx);
      if (
        decision === ProposalStatus.Approved &&
        p.base_body &&
        (!q ||
          q.retired ||
          mergeQuestion(p.base_body, p.body, q.body).conflicts.length)
      )
        throw Error(
          "Published content changed. Request a revision before approval.",
        );
      if (decision === ProposalStatus.Approved && p.retire) {
        if (retirementConflicts(p.base_body, q).length)
          throw Error(
            "Published content changed. Request a revision before approval.",
          );
        if (await countOtherOpenProposals(cx, p.qid, id))
          throw Error(
            "Other open proposals target this question. Decide them before approving its retirement.",
          );
      }
      await recordDecision(cx, id, decision);
      await addReviewEvent(cx, {
        proposal: id,
        actor: u.name,
        event: decision,
        note,
        actorId: u.id,
      });
      await enqueue(cx, "proposal", { id });
      await enqueueNotification(cx, {
        kind: "decision",
        proposal: id,
        decision,
        note,
        actorId: u.id,
        actorName: u.name,
      });
    });
  } catch (e) {
    return (e as Error).message;
  }
  revalidatePath("/proposals/" + id);
  revalidatePath("/review-queue");
  revalidatePath("/proposals");
  return "";
}
/**
 * The author backs out of a proposal: a public, unmerged proposal is
 * withdrawn (the worker then closes its pull request and branch), and a
 * private draft is deleted. Returns an error, or "" on success.
 */
export async function withdraw(_: string, f: FormData) {
  const u = await signed(),
    id = str(f, "id");
  if (!uuidPattern.test(id)) return "Invalid proposal ID.";
  let deleted = false;
  try {
    await transaction(async (cx) => {
      const p = await lockAuthorProposal(cx, id, u.id);
      const exit = p ? authorExit(p) : null;
      if (
        !p ||
        !exit ||
        (f.has("version") && p.version !== Number(str(f, "version")))
      )
        throw Error("The proposal changed. Reload and try again.");
      if (exit === "delete") {
        await deleteDraftProposal(cx, id);
        deleted = true;
        return;
      }
      await withdrawProposal(cx, id);
      await addReviewEvent(cx, {
        proposal: id,
        actor: u.name,
        event: ProposalStatus.Withdrawn,
        note: str(f, "note").slice(0, 2000),
        actorId: u.id,
      });
      await enqueue(cx, "proposal", { id });
    });
  } catch (e) {
    return e instanceof Error ? e.message : "Could not withdraw.";
  }
  revalidatePath("/");
  revalidatePath("/proposals");
  revalidatePath("/review-queue");
  // Only the proposal's own page sends this back link; it no longer exists.
  if (deleted && str(f, "back") === "/proposals?view=mine")
    redirect("/proposals?view=mine");
  revalidatePath("/proposals/" + id);
  return "";
}
