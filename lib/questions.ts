export type Question = {
  id: string;
  questionText: string;
  answerOptions: string[];
  correctAnswers: number | number[];
  questionType?: "multiple-choice" | "true-false";
  explanation?: string;
  difficulty?: "easy" | "medium" | "hard";
  tags?: string[];
};
export type Snapshot = { body: Question; path: string };
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function correct(q: Question) {
  return [q.correctAnswers]
    .flat()
    .map((i) => q.answerOptions[i])
    .sort();
}
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const fields = [
  "questionText",
  "answers",
  "explanation",
  "questionType",
  "difficulty",
  "tags",
] as const;
function value(q: Question, f: (typeof fields)[number]) {
  return f === "answers" ? [q.answerOptions, correct(q)] : q[f];
}
export function mergeQuestion(
  base: Question,
  proposed: Question,
  published: Question,
) {
  const result = { ...published };
  const conflicts: string[] = [];
  for (const f of fields) {
    const old = value(base, f),
      next = value(proposed, f),
      current = value(published, f);
    if (equal(old, next)) continue;
    if (!equal(old, current))
      conflicts.push(
        f === "answers" ? "answer choices or correct answers" : fieldLabel(f),
      );
    if (f === "answers")
      Object.assign(result, {
        answerOptions: proposed.answerOptions,
        correctAnswers: proposed.correctAnswers,
      });
    else if (proposed[f] === undefined) delete result[f];
    else Object.assign(result, { [f]: proposed[f] });
  }
  return { result, conflicts };
}
function fieldLabel(field: string) {
  return (
    (
      {
        questionText: "Question wording",
        questionType: "Question format",
        difficulty: "Difficulty",
        tags: "Tags",
        explanation: "Explanation",
      } as Record<string, string>
    )[field] ?? field
  );
}
export function describeChanges(a: Question, b: Question) {
  const lines: string[] = [];
  if (!equal(a.answerOptions, b.answerOptions)) {
    lines.push(
      equal([...a.answerOptions].sort(), [...b.answerOptions].sort())
        ? "Answer choices reordered."
        : "Answer choices changed.",
    );
  }
  if (!equal(correct(a), correct(b)))
    lines.push(
      `Correct answer changed from “${correct(a).join("”, “")}” to “${correct(b).join("”, “")}”.`,
    );
  for (const f of fields)
    if (f !== "answers" && !equal(a[f], b[f]))
      lines.push(`${fieldLabel(f)} changed.`);
  return lines;
}
export function location(path: string) {
  const [exam, language, domain = "", objective = ""] = path.split("/");
  const format = (s: string) =>
    s.replace(/^(\d+\.\d+)-/, "$1 · ").replaceAll("-", " ");
  return {
    exam,
    language,
    domain,
    objective,
    domainTitle: format(domain),
    objectiveTitle: format(objective),
    folder: path.split("/").slice(0, -1).join("/"),
  };
}
export function safeReturn(url: string | undefined) {
  return url && /^\/(?!\/)/.test(url) && !/[\\\r\n]/.test(url) ? url : "/";
}
const examNames: Record<string, string> = {
  N10: "Network+",
  SY0: "Security+",
  "220": "A+",
  CS0: "CySA+",
  PT0: "PenTest+",
  XK0: "Linux+",
  CV0: "Cloud+",
};
/** "N10-009" becomes "Network+ N10-009". Unknown exam codes are shown as they are. */
export function examTitle(exam: string) {
  const name = examNames[exam.split("-")[0]];
  return name ? name + " " + exam : exam;
}
