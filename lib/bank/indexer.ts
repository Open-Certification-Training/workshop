import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { type PoolClient } from "pg";
import { client, git, github, owner, repo, worktree } from "./git";
import { bank, bankExams, offline } from "./config";
import { env } from "../env";
import { transaction } from "../db";
import {
  getIndexedHead,
  insertRevision,
  lockIndex,
  setIndexedHead,
  upsertQuestion,
} from "../data/questions";
import { getProposalHead, markProposalPublished } from "../data/proposals";
import { flagHistory } from "../data/activity";
import { checkQuestion } from "../validate";
import {
  describeChanges,
  uuidPattern,
  type Question,
  type Snapshot,
} from "../questions";
import { legacyId } from "./ids";
type Entry = Snapshot & { index: number };
type Tree = Map<string, Entry>;
const blobCache = new Map<string, unknown>();
export async function fetchBank() {
  if (!existsSync(worktree + "/.git")) {
    await mkdir(dirname(worktree), { recursive: true });
    await git(
      dirname(worktree),
      "clone",
      "--no-checkout",
      offline ? env.localBank! : `https://github.com/${bank}.git`,
      worktree,
    );
  }
  await git(worktree, "fetch", "--prune", "origin");
  if (offline) return "main";
  if (github)
    return (await (await client()).rest.repos.get({ owner, repo })).data
      .default_branch;
  // A public bank can be read and indexed before the GitHub App is configured;
  // only publishing needs the App.
  const head = await git(worktree, "ls-remote", "--symref", "origin", "HEAD");
  const branch = head.match(/^ref: refs\/heads\/(\S+)\tHEAD$/m)?.[1];
  if (!branch) throw Error("Could not read the bank's default branch.");
  return branch;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function historicalQuestions(document: unknown, strict: boolean): unknown[] {
  if (Array.isArray(document)) return document;
  if (!isRecord(document)) return [];
  if (strict) {
    if (document.question || document.questionText)
      throw Error(
        "Default-branch questions must use the migrated bank schema.",
      );
    return [];
  }
  if (
    typeof document.questionText === "string" &&
    Array.isArray(document.answerOptions) &&
    document.answerOptions.every(isRecord)
  ) {
    const choices = document.answerOptions;
    return [
      {
        questionText: document.questionText,
        answerOptions: choices.map((c) => c.text),
        correctAnswers: [document.correctAnswers]
          .flat()
          .map((id) => choices.findIndex((c) => c.id === id)),
        ...(document.difficulty ? { difficulty: document.difficulty } : {}),
        ...(document.explanation ? { explanation: document.explanation } : {}),
      },
    ];
  }
  if (!Array.isArray(document.question)) return [];
  const result: unknown[] = [];
  for (const item of document.question) {
    if (
      !isRecord(item) ||
      !Array.isArray(item.options) ||
      !item.text ||
      item.text === "question-text"
    )
      continue;
    const options = item.options,
      difficulty = isRecord(document.meta)
        ? document.meta.difficulty
        : undefined;
    result.push({
      questionText: item.text,
      answerOptions: options,
      correctAnswers: [item.correctAnswers ?? item.correctAnswer]
        .flat()
        .map((a) => options.indexOf(a)),
      ...(["easy", "medium", "hard"].includes(String(difficulty))
        ? { difficulty }
        : {}),
      ...(item.explanation ? { explanation: item.explanation } : {}),
    });
  }
  return result;
}
async function loadTree(
  sha: string,
  known: Tree,
  strict: boolean,
  cx: PoolClient,
): Promise<Tree> {
  const tree = new Map<string, Entry>();
  const files = (
    await git(worktree, "ls-tree", "-r", sha, "--", ...bankExams())
  ).split("\n");
  for (const line of files) {
    const m = line.match(/^100(644|755) blob ([a-f0-9]+)\t([^\t]+\.json)$/);
    if (!m || m[3].split("/").length < 5) continue;
    if (!blobCache.has(m[2])) {
      if (blobCache.size > 12000) blobCache.clear();
      const source = await git(worktree, "cat-file", "blob", m[2]);
      try {
        blobCache.set(m[2], JSON.parse(source));
      } catch {
        if (strict) throw Error("Invalid JSON on the default branch: " + m[3]);
        if (source.trim())
          await flagHistory(cx, sha, m[3], "Invalid historical JSON");
        blobCache.set(m[2], null);
      }
    }
    const document = blobCache.get(m[2]);
    if (strict && document === null)
      throw Error("Invalid JSON on the default branch: " + m[3]);
    const data = historicalQuestions(document, strict);
    for (const [index, value] of data.entries()) {
      if (
        !isRecord(value) ||
        typeof value.questionText !== "string" ||
        !Array.isArray(value.answerOptions) ||
        value.correctAnswers == null
      ) {
        if (strict) throw Error("Invalid question in " + m[3]);
        continue;
      }
      // The complete object is validated against the question schema below.
      const raw = value as Question;
      let id = raw.id;
      // Without a stored ID, a question is identified by its file and position.
      const positional = legacyId(m[3], index);
      if (!id && strict) id = positional;
      if (!id) {
        const matches = [...known.entries()].filter(
          ([, e]) => e.body.questionText === raw.questionText,
        );
        const sameFile = matches.filter(([, e]) => e.path === m[3]);
        const candidates = sameFile.length ? sameFile : matches;
        if (candidates.length === 1 && !tree.has(candidates[0][0]))
          id = candidates[0][0];
        else if (known.has(positional) && !tree.has(positional))
          id = positional;
        else {
          id = legacyId(sha + "/" + m[3], index);
          await flagHistory(
            cx,
            sha,
            m[3],
            `Historical question ${index + 1} could not be matched confidently: ${raw.questionText}`,
          );
        }
      }
      if (!uuidPattern.test(id) || tree.has(id))
        throw Error("Missing or duplicate permanent question ID in " + m[3]);
      const body: Question = { ...raw, id };
      const error = checkQuestion(body);
      if (error) {
        if (strict) throw Error(m[3] + ": " + error);
        await flagHistory(
          cx,
          sha,
          m[3],
          "Unrecognized historical question: " + error,
        );
        continue;
      }
      tree.set(id, { body, path: m[3], index });
    }
  }
  return tree;
}
async function record(cx: PoolClient, sha: string, older: Tree, newer: Tree) {
  const meta = (
    await git(worktree, "show", "-s", "--format=%aI%n%an%n%B", sha)
  ).split("\n");
  let author = meta[1];
  const pid = meta
    .slice(2)
    .join("\n")
    .match(/^Workshop-Proposal: ([0-9a-f-]{36})$/m)?.[1];
  if (pid && uuidPattern.test(pid)) {
    const p = await getProposalHead(cx, pid);
    if (p?.head && (await ancestor(p.head, sha))) {
      author = p.author_name;
      await markProposalPublished(cx, pid, sha);
    }
  }
  for (const id of new Set([...older.keys(), ...newer.keys()])) {
    const a = older.get(id),
      b = newer.get(id);
    const changes = !a
      ? ["Question added."]
      : !b
        ? ["Question retired."]
        : describeChanges(a.body, b.body);
    if (a && b && a.path !== b.path)
      changes.push(`Moved from ${a.path} to ${b.path}.`);
    if (!changes.length) continue;
    const value = (b || a)!;
    await insertRevision(cx, {
      qid: id,
      sha,
      path: value.path,
      body: b?.body || null,
      author,
      at: meta[0],
      changes,
    });
    await upsertQuestion(cx, {
      qid: id,
      path: value.path,
      body: value.body,
      sha,
      retired: !b,
    });
  }
}
export async function ancestor(from: string, to: string) {
  try {
    await git(worktree, "merge-base", "--is-ancestor", from, to);
    return true;
  } catch {
    return false;
  }
}
export async function indexBank() {
  const branch = await fetchBank(),
    head = await git(worktree, "rev-parse", "origin/" + branch);
  await transaction(async (cx) => {
    await lockIndex(cx);
    const last = await getIndexedHead(cx);
    if (last === head) return;
    if (last && !(await ancestor(last, head)))
      throw Error(
        "Default branch history was rewritten. Review before rebuilding the index.",
      );
    const commits = (
      await git(
        worktree,
        "rev-list",
        "--reverse",
        "--first-parent",
        last ? last + ".." + head : head,
      )
    )
      .split("\n")
      .filter(Boolean);
    let older: Tree = new Map();
    if (!last) {
      const snapshots = new Map<string, Tree>();
      let known: Tree = new Map();
      for (const sha of [...commits].reverse()) {
        known = await loadTree(sha, known, sha === head, cx);
        snapshots.set(sha, known);
      }
      for (const sha of commits) {
        const newer = snapshots.get(sha)!;
        await record(cx, sha, older, newer);
        older = newer;
      }
    } else {
      older = await loadTree(last, new Map(), true, cx);
      for (const sha of commits) {
        const newer = await loadTree(sha, older, true, cx);
        await record(cx, sha, older, newer);
        older = newer;
      }
    }
    await setIndexedHead(cx, head);
  });
  return { branch, head };
}
