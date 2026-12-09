// Retirement proposals: rules shared by the actions, pages and worker. This
// module has no server imports.
import { describeChanges, type Question } from "./questions";

/** Rationales are required and bounded like other proposal rationales. */
export function checkRetirementRationale(rationale: string) {
  if (!rationale.trim()) return "Explain why this question should be retired.";
  if (rationale.length > 12000) return "Please shorten the rationale.";
  return "";
}

/**
 * Why a retirement can no longer be applied as reviewed: the question is gone,
 * already retired, or its content changed after the retirement was proposed.
 * A move to another file is not a conflict; the worker follows the question.
 */
export function retirementConflicts(
  base: Question | null,
  current: { body: Question; retired: boolean } | undefined,
) {
  if (!base || !current || current.retired)
    return ["question identity or retirement"];
  return describeChanges(base, current.body).length
    ? ["question content published after the retirement was proposed"]
    : [];
}

/**
 * Removes the question at `index` from a bank file's question array. Returns
 * null when the file would be empty, so the caller deletes the file instead,
 * because the bank schema requires a non-empty array.
 *
 * In a bank without stored IDs, a question is identified by its file and
 * position, so removing it would give every later question without an ID a
 * different identity. That is refused.
 */
export function removeQuestion(
  list: Question[],
  index: number,
  storesIds: boolean,
): Question[] | null {
  if (index < 0 || index >= list.length)
    throw Error("Question location changed. Retry after indexing.");
  if (!storesIds && list.slice(index + 1).some((q) => !q.id))
    throw Error(
      "Retiring this question would renumber later questions in its file. Add stored question IDs to the bank first.",
    );
  const rest = list.filter((_, i) => i !== index);
  return rest.length ? rest : null;
}
