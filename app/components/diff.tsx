import { diffChoices, diffWords, type Part } from "@/lib/diff";
import type { Question } from "@/lib/questions";
function Parts({ parts, empty }: { parts: Part[]; empty: string }) {
  if (!parts.length) return <span className="muted">{empty}</span>;
  return (
    <>
      {parts.map((p, i) =>
        p.kind === "add" ? (
          <ins key={i}>{p.text}</ins>
        ) : p.kind === "del" ? (
          <del key={i}>{p.text}</del>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
/** A retirement removes the whole question: every part is shown deleted. */
function RetiredQuestion({ q }: { q: Question }) {
  const right = new Set([q.correctAnswers].flat());
  return (
    <div className="question-card question-diff retirement-diff">
      <p className="diff-legend">
        <del>Removed from the bank</del>
      </p>
      <p className="prompt">
        <del>{q.questionText}</del>
      </p>
      <ol className="choices">
        {q.answerOptions.map((text, i) => (
          <li
            key={i}
            className={"choice removed" + (right.has(i) ? " correct" : "")}
          >
            <span className="letter" aria-hidden="true">
              −
            </span>
            <span className="choice-text">
              <del>{text}</del>
            </span>
            <span className="choice-tag">
              {right.has(i) ? "Correct · Removed" : "Removed"}
            </span>
          </li>
        ))}
      </ol>
      {q.explanation && (
        <>
          <p className="form-label mb-1">Explanation</p>
          <p className="mb-0">
            <del>{q.explanation}</del>
          </p>
        </>
      )}
    </div>
  );
}
export function QuestionDiff({
  base,
  next,
  retire = false,
}: {
  base: Question | null;
  next: Question;
  /** Show the question as removed by a retirement. */
  retire?: boolean;
}) {
  if (retire) return <RetiredQuestion q={base ?? next} />;
  const choices = diffChoices(base, next);
  const explanation = diffWords(
    base ? base.explanation || "" : next.explanation || "",
    next.explanation || "",
  );
  let letter = 0;
  return (
    <div className="question-card question-diff">
      {base && (
        <p className="diff-legend">
          <del>Removed</del> <ins>Added</ins>
        </p>
      )}
      <p className="prompt">
        <Parts
          parts={diffWords(
            base ? base.questionText : next.questionText,
            next.questionText,
          )}
          empty="Your question wording will appear here."
        />
      </p>
      <ol className="choices">
        {choices.map((c, i) => (
          <li
            key={i}
            className={
              "choice" +
              (c.right ? " correct" : "") +
              (c.kind === "removed" ? " removed" : "")
            }
          >
            <span className="letter" aria-hidden="true">
              {c.kind === "removed"
                ? "−"
                : letter < 26
                  ? String.fromCharCode(65 + letter++)
                  : ++letter}
            </span>
            <span className="choice-text">
              <Parts parts={c.parts} empty="Empty choice" />
            </span>
            {c.kind === "removed" ? (
              <span className="choice-tag">Removed</span>
            ) : c.was !== null && c.was !== c.right ? (
              <span className="choice-tag">
                {c.right ? "Now correct" : "No longer correct"}
              </span>
            ) : (
              c.right && <span className="choice-tag">Correct</span>
            )}
          </li>
        ))}
      </ol>
      {explanation.length > 0 && (
        <>
          <p className="form-label mb-1">Explanation</p>
          <p className="mb-0">
            <Parts parts={explanation} empty="" />
          </p>
        </>
      )}
    </div>
  );
}
