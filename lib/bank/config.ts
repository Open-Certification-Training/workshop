import { resolve, sep } from "node:path";
import { env } from "../env";
export const bank = env.githubRepository;
export const offline = env.offline;
/** Top-level exam folders of the bank (BANK_EXAMS, default N10-009). */
export const bankExams = () => env.bankExams;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Whether `target` is a question file the workshop may write:
 * `<exam>/<language>/<domain>/<objective>/<file>.json` under one of the
 * configured exam folders, resolving inside `worktree`.
 */
export function isBankQuestionPath(
  worktree: string,
  target: string,
  exams: readonly string[] = bankExams(),
) {
  const roots = exams.map(escapeRegExp).join("|");
  const shape = new RegExp(
    `^(?:${roots})\\/[\\w.-]+\\/[\\w.-]+\\/[\\w.-]+\\/[\\w.-]+\\.json$`,
  );
  return (
    resolve(worktree, target).startsWith(worktree + sep) && shape.test(target)
  );
}
