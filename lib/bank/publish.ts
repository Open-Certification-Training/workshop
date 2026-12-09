import type { PoolClient } from "pg";
import { bankJson } from "./format";
import { readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { client, git, owner, repo, worktree } from "./git";
import { isBankQuestionPath, offline } from "./config";
import { env } from "../env";
import { pool, transaction, enqueue } from "../db";
import {
  getProposal,
  listProposalsToSync,
  lockProposal,
  markProposalPublished,
  renameProposalQuestion,
  requestProposalChanges,
  setMergedSha,
  setProposalChecks,
  setProposalHead,
  setPullRequest,
} from "../data/proposals";
import { getQuestion } from "../data/questions";
import { renameCommentsQuestion } from "../data/comments";
import { addReviewEvent } from "../data/reviews";
import { enqueueNotification } from "../data/notifications";
import type { ProposalRow, QuestionRow } from "../data/types";
import { ProposalStatus, PENDING_SYNC_STATUSES, statusIn } from "../proposals";
import { mergeQuestion, type Question, uuidPattern } from "../questions";
import { checkQuestion, checkBankFile } from "../validate";
import {
  pullRequestBody,
  requiredChecks,
  type CheckRun,
  type CommitStatus,
} from "../github-checks";
import { ancestor, indexBank } from "./indexer";
import { legacyId } from "./ids";
import { removeQuestion, retirementConflicts } from "../retire";

type Installation = Awaited<ReturnType<typeof client>>;
type Api = Installation | null;

/**
 * Keeps a proposal's branch and pull request in step with it, and merges it
 * once approved and its checks pass. Runs on the worker's single, serialized
 * `bank` queue. Three phases, so no row lock is held during Git or GitHub work:
 *
 * A. `settle`: a short transaction locks and reads the proposal and the
 *    published question, and settles what needs no Git work (already merged,
 *    closed, or in conflict with the published question).
 * B. `buildCommit`, `openPullRequest`, `readChecks`, `mergeWhenReady`: Git and
 *    GitHub work with no transaction held.
 * C. `record`: a short transaction re-reads the row and writes the results,
 *    unless the proposal changed meanwhile; then it re-enqueues instead.
 */
export async function synchronizeProposal(id: string) {
  if (!uuidPattern.test(id)) throw Error("Invalid proposal.");
  const { branch, head } = await indexBank();
  const plan = await settle(id, head);
  if (plan.kind === "publish") await publish(plan, branch, head);
  await indexBank();
}

// ── Phase A ─────────────────────────────────────────────────────────────────

type Pull = { state: string; merged: boolean; merge_commit_sha: string | null };
type Plan =
  | { kind: "done"; closePr?: number; deleteBranch?: string }
  | {
      kind: "publish";
      api: Api;
      /** The row as phase A read it; phase C compares against it. */
      p: ProposalRow;
      current: QuestionRow | undefined;
      result: Question;
    };

/** Drafts and published proposals have nothing to synchronize. */
const syncable = (p: ProposalRow | undefined): p is ProposalRow =>
  !!p &&
  p.status !== ProposalStatus.Draft &&
  p.status !== ProposalStatus.Published;

async function settle(id: string, head: string): Promise<Plan> {
  // GitHub is read before the lock is taken: the pull request is fetched once,
  // and only the worker writes `pr`, so the locked row still refers to it.
  const seen = await getProposal(id);
  if (!syncable(seen)) return { kind: "done" };
  const api = offline ? null : await client();
  const pull: Pull | null =
    api && seen.pr
      ? (await api.rest.pulls.get({ owner, repo, pull_number: seen.pr })).data
      : null;
  const mergedSha = pull?.merged ? pull.merge_commit_sha : null;
  const published = mergedSha ? await ancestor(mergedSha, head) : false;

  const plan = await transaction(async (cx): Promise<Plan> => {
    const p = await lockProposal(cx, id);
    if (!syncable(p)) return { kind: "done" };
    if (p.pr !== seen.pr) {
      await enqueue(cx, "proposal", { id });
      return { kind: "done" };
    }
    if (mergedSha) {
      if (published) await markProposalPublished(cx, id, mergedSha);
      return { kind: "done" };
    }
    if (
      p.status === ProposalStatus.Declined ||
      p.status === ProposalStatus.ChangesRequested ||
      p.status === ProposalStatus.Withdrawn
    ) {
      return {
        kind: "done",
        closePr: p.pr && pull?.state === "open" ? p.pr : undefined,
        // A withdrawn proposal will not be revised, so its branch goes too.
        deleteBranch:
          p.status === ProposalStatus.Withdrawn
            ? "workshop/" + p.id
            : undefined,
      };
    }
    if (!statusIn(p.status, PENDING_SYNC_STATUSES)) return { kind: "done" };
    const current = await getQuestion(p.qid, cx);
    const merged: { result: Question; conflicts: string[] } =
      p.base_body && current
        ? mergeQuestion(p.base_body, p.body, current.body)
        : { result: p.body, conflicts: [] };
    if (
      (p.base_body && (!current || current.retired)) ||
      (!p.base_body && current)
    )
      merged.conflicts.push("question identity or retirement");
    // A retirement removes the question as reviewed: any published change to
    // its content since then needs a fresh review.
    if (p.retire) merged.conflicts = retirementConflicts(p.base_body, current);
    if (merged.conflicts.length) {
      await requestChanges(cx, id, merged.conflicts);
      return { kind: "done", closePr: p.pr ?? undefined };
    }
    return { kind: "publish", api, p, current, result: merged.result };
  });
  // Closing is idempotent: if it fails, the retry finds the status committed
  // and closes the pull request if it is still open.
  if (api && plan.kind === "done" && plan.closePr)
    await api.rest.pulls.update({
      owner,
      repo,
      pull_number: plan.closePr,
      state: "closed",
    });
  if (plan.kind === "done" && plan.deleteBranch)
    await deleteBranch(api, plan.deleteBranch);
  return plan;
}

/** Deletes a proposal branch; a branch that is already gone is fine. */
async function deleteBranch(api: Api, name: string) {
  if (api) {
    try {
      await api.rest.git.deleteRef({ owner, repo, ref: "heads/" + name });
    } catch (e) {
      // GitHub answers 422 ("Reference does not exist") or 404.
      const status = (e as { status?: number }).status;
      if (status !== 404 && status !== 422) throw e;
    }
  } else if (await git(worktree, "ls-remote", "origin", "refs/heads/" + name))
    await git(worktree, "push", "origin", "--delete", "refs/heads/" + name);
}

async function requestChanges(cx: PoolClient, id: string, conflicts: string[]) {
  const reason =
    "Published content changed. Please reconcile " +
    conflicts.join(", ") +
    " and submit for fresh review.";
  await requestProposalChanges(cx, id);
  await addReviewEvent(cx, {
    proposal: id,
    actor: "Question Workshop",
    event: ProposalStatus.ChangesRequested,
    note: reason,
  });
  await enqueueNotification(cx, {
    kind: "decision",
    proposal: id,
    decision: ProposalStatus.ChangesRequested,
    note: reason,
    actorId: null,
    actorName: "Question Workshop",
  });
}

// ── Phase B ─────────────────────────────────────────────────────────────────

type Commit = {
  revision: string;
  title: string;
  trailer: string;
  /** The question's new positional ID, if adding it gave it one. */
  qid: string;
};

async function buildCommit(
  p: ProposalRow,
  current: QuestionRow | undefined,
  result: Question,
  head: string,
  name: string,
): Promise<Commit> {
  const error = checkQuestion(result);
  if (error) throw Error(error);
  const target = current?.path || p.path;
  const file = resolve(worktree, target);
  if (!isBankQuestionPath(worktree, target))
    throw Error("Unsupported bank path.");
  await git(worktree, "checkout", "--detach", "--force", head);
  const list: Question[] = existsSync(file)
    ? JSON.parse(await readFile(file, "utf8"))
    : [];
  const schema = JSON.parse(await git(worktree, "show", head + ":schema.json"));
  // Banks without stored IDs identify a question by its file and position,
  // the same rule the indexer applies; the ID is never written to them.
  const storesIds = Boolean(schema?.$defs?.question?.required?.includes("id"));
  const index = list.findIndex(
    (q, i) => (q.id || legacyId(target, i)) === p.qid,
  );
  if (Boolean(p.base_body) !== index >= 0)
    throw Error("Question location changed. Retry after indexing.");
  let qid = p.qid;
  if (p.retire) {
    // The schema requires a non-empty array, so the last question's file goes.
    const rest = removeQuestion(list, index, storesIds);
    if (rest) {
      checkBankFile(schema, rest);
      await writeFile(file, await bankJson(rest));
    } else await rm(file);
  } else {
    const keepId = storesIds || Boolean(index >= 0 && list[index].id);
    const { id: _stored, ...unidentified } = result;
    const written = (keepId ? result : unidentified) as Question;
    if (index < 0) list.push(written);
    else list[index] = written;
    // A new question takes the identity of the position it is added at.
    if (!keepId && index < 0) qid = legacyId(target, list.length - 1);
    checkBankFile(schema, list);
    await writeFile(file, await bankJson(list));
  }
  await git(worktree, "add", "--all", "--", target);
  const title =
    (p.retire ? "Retire: " : p.base_body ? "Edit: " : "Add: ") +
    p.body.questionText.replace(/\s+/g, " ").slice(0, 92);
  const trailer =
    `Workshop-Proposal: ${p.id}` +
    (p.credit ? `\nCo-authored-by: ${p.credit.name} <${p.credit.email}>` : "");
  const remote = (
    await git(worktree, "ls-remote", "origin", "refs/heads/" + name)
  ).split("\t")[0];
  const tree = await git(worktree, "write-tree");
  // Reuse the pushed commit when it already holds this change on this base.
  if (
    remote &&
    (await git(worktree, "show", "-s", "--format=%T%n%P%n%B", remote).catch(
      () => "",
    )) ===
      tree + "\n" + head + "\n" + title + "\n\n" + trailer
  )
    return { revision: remote, title, trailer, qid };
  await git(worktree, "commit", "--allow-empty", "-m", title, "-m", trailer);
  const revision = await git(worktree, "rev-parse", "HEAD");
  await git(
    worktree,
    "push",
    `--force-with-lease=refs/heads/${name}:${remote}`,
    "origin",
    revision + ":refs/heads/" + name,
  );
  return { revision, title, trailer, qid };
}

/** Finds the branch's unmerged pull request, opening or updating it as needed. */
async function openPullRequest(
  api: Installation,
  name: string,
  branch: string,
  title: string,
  body: string,
) {
  let pull:
    | {
        number: number;
        html_url: string;
        state: string;
        title: string;
        body?: string | null;
      }
    | undefined = (
    await api.rest.pulls.list({
      owner,
      repo,
      head: owner + ":" + name,
      base: branch,
      state: "all",
    })
  ).data.find((x) => !x.merged_at);
  if (!pull)
    pull = (
      await api.rest.pulls.create({
        owner,
        repo,
        head: name,
        base: branch,
        title,
        body,
      })
    ).data;
  else if (
    pull.state !== "open" ||
    pull.title !== title ||
    (pull.body || "") !== body
  )
    await api.rest.pulls.update({
      owner,
      repo,
      pull_number: pull.number,
      title,
      body,
      state: "open",
    });
  return { number: pull.number, url: pull.html_url };
}

async function readChecks(api: Installation, revision: string) {
  const runs: CheckRun[] = await api.paginate(api.rest.checks.listForRef, {
    owner,
    repo,
    ref: revision,
    filter: "latest",
    per_page: 100,
  });
  const statuses: CommitStatus[] = (
    await api.rest.repos.getCombinedStatusForRef({
      owner,
      repo,
      ref: revision,
      per_page: 100,
    })
  ).data.statuses;
  return { runs, statuses };
}

/**
 * What phase B did about merging:
 * - "skip": not approved; nothing more to do.
 * - "requeue": run again (the expected head or pull request is not committed
 *   yet, the default branch moved, or the proposal changed).
 * - "pending": required checks are still running; a check_suite webhook or the
 *   five-minute reconcile resumes the merge.
 * - "merged": merged at the proposal's head.
 */
type MergeOutcome = "skip" | "requeue" | "pending" | "merged";

async function mergeWhenReady(
  api: Api,
  p: ProposalRow,
  commit: Commit,
  pr: number | null,
  checks: { runs: CheckRun[]; statuses: CommitStatus[] },
  branch: string,
  head: string,
  name: string,
): Promise<MergeOutcome> {
  if (p.status !== ProposalStatus.Approved) return "skip";
  // Commit the expected head before the irreversible merge so retries can
  // identify it: merge only once phase A read this head (and, with GitHub,
  // a pull request) from the database. Phase C writes them otherwise.
  if (p.head !== commit.revision || (api && !p.pr)) return "requeue";
  if (api) {
    // GitHub enforces required, up-to-date checks when the default branch has
    // a strict rule. Without one, the workshop applies the same rule itself.
    const enforced = await branchRule(api, branch);
    if (!enforced.strict) {
      const tip = (await api.rest.repos.getBranch({ owner, repo, branch })).data
        .commit.sha;
      // The default branch moved: rebuild on the new tip and recheck.
      if (tip !== head) return "requeue";
    }
    const gate = requiredChecks(enforced.checks, checks.runs, checks.statuses);
    if (gate.state === "pending") return "pending";
    if (gate.state === "failed")
      throw Error(
        "Required repository checks failed: " + gate.failed.join(", ") + ".",
      );
    if (await changedSince(p)) return "requeue";
    const res = await api.rest.pulls.merge({
      owner,
      repo,
      // With an installation, a pull request was found or opened above.
      pull_number: pr!,
      sha: commit.revision,
      merge_method: "merge",
      commit_title: commit.title,
      commit_message: commit.trailer,
    });
    if (!res.data.merged) throw Error("GitHub is waiting for required checks.");
    // The merge commit keeps the history; the proposal branch is no longer needed.
    await api.rest.git
      .deleteRef({ owner, repo, ref: "heads/" + name })
      .catch(() => undefined);
  } else {
    if (await changedSince(p)) return "requeue";
    // A regular fast-forward push fails if the default branch has advanced.
    await git(
      worktree,
      "push",
      "origin",
      commit.revision + ":refs/heads/" + branch,
    );
  }
  return "merged";
}

/** Whether the proposal's content or status changed after phase A read it. */
function changed(before: ProposalRow, now: ProposalRow | undefined) {
  return !now || now.version !== before.version || now.status !== before.status;
}
async function changedSince(p: ProposalRow) {
  return changed(p, await getProposal(p.id));
}

// ── Phase C ─────────────────────────────────────────────────────────────────

async function record(
  a: ProposalRow,
  commit: Commit,
  pull: { number: number; url: string } | null,
  checks: { runs: CheckRun[]; statuses: CommitStatus[] } | null,
  outcome: MergeOutcome,
) {
  const id = a.id;
  await transaction(async (cx) => {
    const p = await lockProposal(cx, id);
    const stale = changed(a, p);
    if (stale && outcome !== "merged") {
      // Written for an older version: build again from the current one.
      if (p) await enqueue(cx, "proposal", { id });
      return;
    }
    if (commit.qid !== a.qid) {
      await renameProposalQuestion(cx, id, commit.qid);
      await renameCommentsQuestion(cx, a.qid, commit.qid);
    }
    if (pull) await setPullRequest(cx, id, pull.number, pull.url);
    await setProposalHead(cx, id, commit.revision);
    if (checks)
      await setProposalChecks(cx, id, [
        ...checks.runs.map((c) => ({
          name: c.name,
          state: c.conclusion || c.status,
        })),
        ...checks.statuses.map((s) => ({ name: s.context, state: s.state })),
      ]);
    // The merge cannot be undone, so its commit is recorded even if the
    // proposal changed meanwhile; the indexer then marks it published.
    if (outcome === "merged") await setMergedSha(cx, id, commit.revision);
    if (outcome === "requeue" || stale) await enqueue(cx, "proposal", { id });
  });
}

// ── The phases together ─────────────────────────────────────────────────────

async function publish(
  plan: Extract<Plan, { kind: "publish" }>,
  branch: string,
  head: string,
) {
  const { api, p } = plan;
  const name = "workshop/" + p.id;
  const commit = await buildCommit(p, plan.current, plan.result, head, name);
  const pull = api
    ? await openPullRequest(
        api,
        name,
        branch,
        commit.title,
        pullRequestBody(p.rationale, env.appUrl, p.id),
      )
    : null;
  const checks = api ? await readChecks(api, commit.revision) : null;
  const outcome = await mergeWhenReady(
    api,
    p,
    commit,
    pull?.number ?? p.pr,
    checks ?? { runs: [], statuses: [] },
    branch,
    head,
    name,
  );
  await record(p, commit, pull, checks, outcome);
}

/** Checks the workshop requires before merging when the bank has no strict rule. */
export function fallbackChecks() {
  return env.requiredChecks;
}
export async function branchRule(api: Installation, branch: string) {
  try {
    const checks = (
      await api.rest.repos.getBranchProtection({ owner, repo, branch })
    ).data.required_status_checks;
    if (checks?.strict && checks.contexts?.length)
      return { strict: true, checks: checks.contexts };
  } catch (e) {
    if ((e as { status?: number }).status !== 404) throw e;
  }
  return { strict: false, checks: fallbackChecks() };
}
export async function reconcile() {
  await indexBank();
  for (const id of await listProposalsToSync())
    await enqueue(pool, "proposal", { id });
}
