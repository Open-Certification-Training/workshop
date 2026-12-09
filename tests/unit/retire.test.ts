import test from "node:test";
import assert from "node:assert/strict";
import type { Question } from "../../lib/questions";
import {
  checkRetirementRationale,
  removeQuestion,
  retirementConflicts,
} from "../../lib/retire";

const q = (id: string, questionText = "Which device?"): Question => ({
  id,
  questionText,
  answerOptions: ["Router", "Switch"],
  correctAnswers: 0,
});
const a = q("fd0cae78-bc6d-422a-b036-30c1ecb3abd1"),
  b = q("0b7f5b0e-3c1d-4f43-9a52-0e1f8b3c9d21", "Which cable?"),
  c = q("6a1f2d34-5e6f-4a7b-8c9d-0e1f2a3b4c5d", "Which port?");

test("a retirement needs a rationale", () => {
  assert.match(checkRetirementRationale("  "), /Explain why/);
  assert.match(checkRetirementRationale("x".repeat(12001)), /shorten/);
  assert.equal(checkRetirementRationale("Duplicate of another question."), "");
});

test("retiring removes only that question from its file", () => {
  assert.deepEqual(removeQuestion([a, b, c], 1, true), [a, c]);
  assert.deepEqual(removeQuestion([a, b], 0, true), [b]);
});

test("retiring a file's only question deletes the file", () => {
  assert.equal(removeQuestion([a], 0, true), null);
  const { id: _id, ...unidentified } = a;
  assert.equal(removeQuestion([unidentified as Question], 0, false), null);
});

test("retiring a question that moved within its file is refused", () => {
  assert.throws(() => removeQuestion([a], 1, true), /location changed/);
  assert.throws(() => removeQuestion([a], -1, true), /location changed/);
});

test("retiring would not renumber positional questions", () => {
  const strip = ({ id: _id, ...rest }: Question) => rest as Question;
  // Later questions without stored IDs would take a new positional identity.
  assert.throws(
    () => removeQuestion([strip(a), strip(b)], 0, false),
    /renumber later questions/,
  );
  // The last question, or later questions with stored IDs, are safe.
  assert.deepEqual(removeQuestion([strip(a), strip(b)], 1, false), [strip(a)]);
  assert.deepEqual(removeQuestion([strip(a), b], 0, false), [b]);
});

test("a retirement conflicts with published changes to the question", () => {
  assert.deepEqual(retirementConflicts(a, { body: a, retired: false }), []);
  assert.deepEqual(
    retirementConflicts(a, {
      body: { ...a, explanation: "Routers forward between networks." },
      retired: false,
    }),
    ["question content published after the retirement was proposed"],
  );
  for (const current of [undefined, { body: a, retired: true }])
    assert.deepEqual(retirementConflicts(a, current), [
      "question identity or retirement",
    ]);
  assert.deepEqual(retirementConflicts(null, { body: a, retired: false }), [
    "question identity or retirement",
  ]);
});
