"use server";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { transaction, enqueue } from "@/lib/db";
import { lockAuthorProposal } from "@/lib/data/proposals";
import { getPublishedRevision, getQuestion } from "@/lib/data/questions";
import { getCreditProfile } from "@/lib/data/credit";
import { addReviewEvent } from "@/lib/data/reviews";
import { recordPilotStage } from "@/lib/data/activity";
import {
  countOtherOpenProposals,
  insertRetirement,
  resubmitRetirement,
} from "@/lib/data/retirements";
import { ProposalStatus } from "@/lib/proposals";
import { uuidPattern } from "@/lib/questions";
import { checkRetirementRationale } from "@/lib/retire";
import { contributor, str } from "@/lib/actions";

const otherProposalsOpen =
  "Other open proposals target this question. Retire it after they are reviewed or published.";

function checkInput(rationale: string, source: string) {
  const error = checkRetirementRationale(rationale);
  if (error) return error;
  if (source.length > 2000) return "Please shorten the source.";
  if (source && !/^https?:\/\//i.test(source))
    return "Use a full http or https URL for the source.";
  return "";
}

/** Reads the published question a retirement would remove. */
async function published(cx: PoolClient, qid: string) {
  const q = await getQuestion(qid, cx);
  if (!q || q.retired) throw Error("This question is already retired.");
  const base = await getPublishedRevision(qid, q.sha, cx);
  if (!base) throw Error("Published revision unavailable.");
  return { q, body: base.body };
}

/** Submits a proposal to retire a published question. */
export async function proposeRetirement(_: string, f: FormData) {
  const u = await contributor(),
    qid = str(f, "qid"),
    rationale = str(f, "rationale"),
    source = str(f, "source");
  if (!uuidPattern.test(qid)) return "Invalid question.";
  const invalid = checkInput(rationale, source);
  if (invalid) return invalid;
  const id = randomUUID();
  try {
    await transaction(async (cx) => {
      // Serializes concurrent proposals for the same question.
      await cx.query("select 1 from questions where qid=$1 for update", [qid]);
      const { q, body } = await published(cx, qid);
      if (await countOtherOpenProposals(cx, qid, id))
        throw Error(otherProposalsOpen);
      const c = await getCreditProfile(u.id, cx);
      await insertRetirement(cx, {
        id,
        qid,
        authorId: u.id,
        authorName: u.name,
        baseSha: q.sha,
        body,
        path: q.path,
        rationale,
        source,
        credit: c?.selected ? { name: c.login, email: c.selected } : null,
        discussionId: null,
      });
      await recordPilotStage(u.id, "Submitted proposal", cx);
      await addReviewEvent(cx, {
        proposal: id,
        actor: u.name,
        event: "Submitted for review",
      });
      await enqueue(cx, "proposal", { id });
    });
  } catch (e) {
    return e instanceof Error ? e.message : "Could not submit.";
  }
  revalidatePath("/questions/" + qid);
  revalidatePath("/proposals");
  redirect("/proposals/" + id);
}

/** Resubmits the author's retirement after a request for changes. */
export async function reviseRetirement(_: string, f: FormData) {
  const u = await contributor(),
    id = str(f, "id"),
    version = Number(str(f, "version")),
    rationale = str(f, "rationale"),
    source = str(f, "source");
  if (!uuidPattern.test(id)) return "Invalid proposal.";
  const invalid = checkInput(rationale, source);
  if (invalid) return invalid;
  try {
    await transaction(async (cx) => {
      const p = await lockAuthorProposal(cx, id, u.id);
      if (
        !p ||
        !p.retire ||
        p.version !== version ||
        (p.status !== ProposalStatus.ChangesRequested &&
          p.status !== ProposalStatus.Submitted)
      )
        throw Error(
          "The proposal changed. Reload to see the latest version before saving.",
        );
      const { q, body } = await published(cx, p.qid);
      if (await countOtherOpenProposals(cx, p.qid, id))
        throw Error(otherProposalsOpen);
      await resubmitRetirement(cx, {
        id,
        baseSha: q.sha,
        body,
        path: q.path,
        rationale,
        source,
      });
      await addReviewEvent(cx, {
        proposal: id,
        actor: u.name,
        event: "Submitted for review",
      });
      await enqueue(cx, "proposal", { id });
    });
  } catch (e) {
    return e instanceof Error ? e.message : "Could not submit.";
  }
  revalidatePath("/proposals/" + id);
  revalidatePath("/proposals");
  return "";
}
