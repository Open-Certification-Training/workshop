"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveProposal } from "../proposals/actions";
import { editorOpened } from "./actions";
import {
  describeChanges,
  location,
  mergeQuestion,
  correct,
  type Question,
} from "@/lib/questions";
import { QuestionCard } from "../components/question-card";
import { QuestionDiff } from "../components/diff";
type Props = {
  initial: Question;
  base: Question | null;
  baseSha: string;
  id: string;
  version: number;
  rationale: string;
  help: string;
  source: string;
  folders: string[];
  folder: string;
  discussion: string;
  conflict: boolean;
  draft: boolean;
  storageKey: string;
};
export default function Editor(p: Props) {
  const router = useRouter();
  const [status, action, pending] = useActionState(
      async (prev: string, f: FormData) => {
        const result = await saveProposal(prev, f);
        if (result.startsWith("/proposals/")) {
          try {
            sessionStorage.removeItem("workshop-editor:" + p.storageKey);
          } catch {}
          router.push(result);
          return "";
        }
        return result;
      },
      "",
    ),
    [tab, setTab] = useState("Edit");
  const [prompt, setPrompt] = useState(p.initial.questionText),
    [explanation, setExplanation] = useState(p.initial.explanation || "");
  const [choices, setChoices] = useState(() =>
    p.initial.answerOptions.map((text, i) => ({
      key: String(i),
      text,
      right: [p.initial.correctAnswers].flat().includes(i),
    })),
  );
  const [why, setWhy] = useState(p.rationale),
    [source, setSource] = useState(p.source),
    [folder, setFolder] = useState(p.folder),
    [format, setFormat] = useState(p.initial.questionType || "multiple-choice");
  const [ready, setReady] = useState(false),
    [saved, setSaved] = useState(false),
    [recovered, setRecovered] = useState(false);
  const key = "workshop-editor:" + p.storageKey;
  useEffect(() => {
    void editorOpened().catch(() => {});
  }, []);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw);
        // Restoring the tab's recovery copy must happen after hydration, so it
        // runs in an effect on purpose.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPrompt(d.prompt);
        setExplanation(d.explanation);
        setChoices(d.choices);
        setWhy(d.why);
        setSource(d.source);
        setFolder(d.folder);
        setFormat(d.format);
        if (p.base && d.base && d.sha !== p.baseSha) {
          const draft = {
            ...d.base,
            questionText: d.prompt,
            answerOptions: d.choices.map((c: { text: string }) => c.text),
            correctAnswers: d.choices.flatMap(
              (c: { right: boolean }, i: number) => (c.right ? [i] : []),
            ),
            explanation: d.explanation || undefined,
          };
          const combined = mergeQuestion(d.base, draft, p.base);
          setPrompt(combined.result.questionText);
          setExplanation(combined.result.explanation || "");
          setChoices(
            combined.result.answerOptions.map((text, i) => ({
              key: String(i),
              text,
              right: correct(combined.result).includes(text),
            })),
          );
          setRecovered(combined.conflicts.length > 0);
        } else setRecovered(Boolean(d.recovered));
      }
    } catch {}
    setReady(true);
    // Restore once per storage key; later prop changes must not re-merge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          prompt,
          explanation,
          choices,
          why,
          source,
          folder,
          format,
          base: p.base,
          sha: p.baseSha,
          recovered,
        }),
      );
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reports whether sessionStorage accepted the write
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [
    prompt,
    explanation,
    choices,
    why,
    source,
    folder,
    format,
    key,
    ready,
    recovered,
    p.base,
    p.baseSha,
  ]);
  const body: Question = {
    ...p.initial,
    questionText: prompt.trim(),
    answerOptions: choices.map((c) => c.text.trim()),
    correctAnswers: choices.flatMap((c, i) => (c.right ? [i] : [])),
  };
  if (p.initial.questionType || format === "true-false")
    body.questionType = format;
  else delete body.questionType;
  if (explanation.trim()) body.explanation = explanation.trim();
  else delete body.explanation;
  const differences = p.base ? describeChanges(p.base, body) : [];
  const side = tab === "Edit" ? (p.base ? "Compare" : "Learner preview") : tab;
  const checks: [boolean, string][] = [
    [folder !== "", "Exam objective chosen"],
    [body.questionText !== "", "Question wording written"],
    [
      body.answerOptions.length >= 2 && body.answerOptions.every(Boolean),
      "At least two choices, none empty",
    ],
    [choices.some((c) => c.right), "A correct answer marked"],
    [why.trim() !== "", "Rationale for the reviewer written"],
  ];
  function move(i: number, d: number) {
    const list = [...choices];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    setChoices(list);
  }
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="qid" value={body.id} />
      <input type="hidden" name="version" value={p.version} />
      <input type="hidden" name="base" value={p.baseSha} />
      <input type="hidden" name="body" value={JSON.stringify(body)} />
      <input type="hidden" name="discussion" value={p.discussion} />
      {recovered && p.base && (
        <div className="alert alert-warning">
          <strong>Your recovered draft overlaps a newer publication.</strong>
          <p>Compare the current wording below before submitting.</p>
          <QuestionCard q={p.base} />
        </div>
      )}
      <div className="tabs">
        {["Edit", "Learner preview", "Compare"].map((t) => (
          <button
            key={t}
            type="button"
            className={
              (t === "Edit" ? "tab-edit " : "") +
              (tab === t ? "is-tab " : "") +
              (side === t ? "is-side" : "")
            }
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div
        className={
          "editor-grid " + (tab === "Edit" ? "show-form" : "show-side")
        }
      >
        <div className="editor-form surface form-stack">
          <div>
            <label className="form-label" htmlFor="folder">
              Exam objective
            </label>
            <select
              id="folder"
              className="form-select"
              name="folder"
              disabled={!!p.base}
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            >
              <option value="">Select an objective</option>
              {p.folders.map((f) => (
                <option key={f} value={f}>
                  {location(f + "/q").objectiveTitle} · {f.split("/")[1]}
                </option>
              ))}
            </select>
            {p.base && <input type="hidden" name="folder" value={folder} />}
          </div>
          <div>
            <label htmlFor="prompt" className="form-label">
              Question wording
            </label>
            <textarea
              id="prompt"
              className="form-control"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="format" className="form-label">
              Question format
            </label>
            <select
              id="format"
              className="form-select"
              value={format}
              onChange={(e) => setFormat(e.target.value as typeof format)}
            >
              <option value="multiple-choice">Multiple choice</option>
              <option value="true-false">True / false</option>
            </select>
          </div>
          <fieldset>
            <legend className="form-label">Answer choices</legend>
            <p className="small-note muted">
              Check every correct answer. Use the arrows to change the order.
            </p>
            <div className="choice-head" aria-hidden="true">
              <span>Correct</span>
              <span>Choice</span>
            </div>
            {choices.map((c, i) => (
              <div key={c.key} className="choice-edit">
                <input
                  aria-label={"Choice " + (i + 1) + " is correct"}
                  type="checkbox"
                  className="form-check-input mt-0"
                  checked={c.right}
                  onChange={(e) =>
                    setChoices(
                      choices.map((x) =>
                        x.key === c.key ? { ...x, right: e.target.checked } : x,
                      ),
                    )
                  }
                />
                <input
                  aria-label={"Choice " + (i + 1)}
                  className="form-control"
                  value={c.text}
                  onChange={(e) =>
                    setChoices(
                      choices.map((x) =>
                        x.key === c.key ? { ...x, text: e.target.value } : x,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className="btn btn-light"
                  aria-label={"Move choice " + (i + 1) + " up"}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="btn btn-light"
                  aria-label={"Move choice " + (i + 1) + " down"}
                  disabled={i === choices.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="btn btn-light"
                  aria-label={"Remove choice " + (i + 1)}
                  disabled={choices.length <= 2}
                  onClick={() =>
                    setChoices(choices.filter((x) => x.key !== c.key))
                  }
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-light"
              onClick={() =>
                setChoices([
                  ...choices,
                  { key: crypto.randomUUID(), text: "", right: false },
                ])
              }
            >
              Add choice
            </button>
          </fieldset>
          <div>
            <label className="form-label" htmlFor="explanation">
              Answer explanation
            </label>
            <textarea
              id="explanation"
              className="form-control"
              rows={3}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </div>
        </div>
        <div className="editor-side">
          <div>
            {side === "Learner preview" ? (
              <QuestionCard q={body} />
            ) : (
              <>
                <div className="section-head">
                  <h2>{p.base ? "Proposed changes" : "New question"}</h2>
                </div>
                {p.base && (
                  <ul>
                    {differences.length ? (
                      differences.map((x) => <li key={x}>{x}</li>)
                    ) : (
                      <li>No changes yet.</li>
                    )}
                  </ul>
                )}
                <QuestionDiff base={p.base} next={body} />
              </>
            )}
          </div>
        </div>
        <div className="editor-meta section-block form-stack">
          <div>
            <label htmlFor="why" className="form-label">
              Rationale for the reviewer
            </label>
            <textarea
              id="why"
              name="rationale"
              className="form-control"
              rows={2}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="source">
              Source reference (optional)
            </label>
            <input
              id="source"
              name="source"
              type="url"
              className="form-control"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="pilot-help">
              Did you need help from someone who knows Git?
            </label>
            <select
              className="form-select"
              name="pilot_help"
              id="pilot-help"
              defaultValue={p.help}
            >
              <option value="">Optional pilot feedback</option>
              <option value="no">No, I did this myself</option>
              <option value="yes">Yes, I needed help</option>
            </select>
          </div>
          {(p.conflict || recovered) && (
            <label>
              <input type="checkbox" required /> I compared my edits with the
              newer published version.
            </label>
          )}
          <ul className="checklist" aria-label="Before you submit">
            {checks.map(([ok, label]) => (
              <li key={label} className={ok ? "done" : "todo"}>
                {label}
                <span className="visually-hidden">
                  {ok ? " (done)" : " (to do)"}
                </span>
              </li>
            ))}
          </ul>
          {status && (
            <p role="alert" className="alert alert-warning">
              {status}
            </p>
          )}
          <div className="actions">
            <button
              disabled={pending}
              className="btn btn-primary"
              name="intent"
              value="submit"
            >
              Submit for review
            </button>
            {p.draft && (
              <button
                disabled={pending}
                className="btn btn-light"
                name="intent"
                value="draft"
                formNoValidate
              >
                Save draft
              </button>
            )}
            {saved && <small className="muted">Autosaved in this tab</small>}
          </div>
        </div>
      </div>
    </form>
  );
}
