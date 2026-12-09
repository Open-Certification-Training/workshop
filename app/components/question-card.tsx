"use client";
import { useState } from "react";
import type { Question } from "@/lib/questions";
export function QuestionCard({
  q,
  promptAs: Prompt = "p",
}: {
  q: Question;
  promptAs?: "p" | "h2";
}) {
  const right = new Set(
    [q.correctAnswers].flat().filter((i) => i < q.answerOptions.length),
  );
  const multi = right.size > 1;
  const [picked, setPicked] = useState<number[]>([]),
    [shown, setShown] = useState(false),
    [error, setError] = useState("");
  const chosen = picked.filter((i) => i < q.answerOptions.length);
  const passed =
    chosen.length === right.size && chosen.every((i) => right.has(i));
  function pick(i: number) {
    setError("");
    if (!multi) {
      setPicked([i]);
      setShown(true);
    } else if (!shown)
      setPicked(
        picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i],
      );
  }
  return (
    <div className="question-card">
      <Prompt className="prompt">
        {q.questionText || "Your question wording will appear here."}
      </Prompt>
      {multi && !shown && (
        <p className="small-note muted">Select {right.size} answers.</p>
      )}
      <ol className="choices">
        {q.answerOptions.map((s, i) => {
          const on = chosen.includes(i),
            ok = shown && right.has(i),
            wrong = shown && on && !right.has(i);
          return (
            <li key={i}>
              <button
                type="button"
                className={
                  "choice" +
                  (ok ? " correct" : wrong ? " wrong" : on ? " picked" : "")
                }
                aria-pressed={on}
                onClick={() => pick(i)}
              >
                <span className="letter" aria-hidden="true">
                  {i < 26 ? String.fromCharCode(65 + i) : i + 1}
                </span>
                <span className="choice-text">{s || "Empty choice"}</span>
                {ok && <span className="choice-tag">Correct</span>}
                {wrong && <span className="choice-tag">Your answer</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <div aria-live="polite">
        {shown && (
          <div className="answer">
            <p className="mb-1">
              <strong>
                {!right.size
                  ? "Select a correct answer in the editor."
                  : !chosen.length
                    ? "Correct answer" + (multi ? "s" : "") + " shown above."
                    : passed
                      ? "Correct."
                      : "Not quite."}
              </strong>
            </p>
            {q.explanation && <p className="mb-0">{q.explanation}</p>}
          </div>
        )}
        {error && <p className="choice-error">{error}</p>}
      </div>
      <div className="inline-actions mt-3">
        {multi && !shown && (
          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() =>
              chosen.length
                ? setShown(true)
                : setError("Choose an answer first.")
            }
          >
            Check answer
          </button>
        )}
        {shown ? (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setPicked([]);
              setShown(false);
            }}
          >
            Try again
          </button>
        ) : (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setError("");
              setShown(true);
            }}
          >
            Reveal correct answer{multi ? "s" : ""}
          </button>
        )}
      </div>
    </div>
  );
}
