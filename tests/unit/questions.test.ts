import test from "node:test";
import assert from "node:assert/strict";
import {
  describeChanges,
  mergeQuestion,
  safeReturn,
  type Question,
} from "../../lib/questions";
import { checkQuestion } from "../../lib/validate";
const base: Question = {
  id: "fd0cae78-bc6d-422a-b036-30c1ecb3abd1",
  questionText: "Which device?",
  answerOptions: ["Router", "Switch"],
  correctAnswers: 0,
};
test("choice reordering preserves a selected answer and produces an order-only diff", () => {
  const next = {
    ...base,
    answerOptions: ["Switch", "Router"],
    correctAnswers: [1],
  };
  assert.deepEqual(describeChanges(base, next), ["Answer choices reordered."]);
  assert.equal(checkQuestion(next), "");
});
test("competing answer changes require fresh review; independent edits are preserved", () => {
  const approved = { ...base, correctAnswers: [1] },
    draft = { ...base, correctAnswers: [0, 1] };
  assert.ok(mergeQuestion(base, draft, approved).conflicts.length);
  const separate = mergeQuestion(
    base,
    { ...base, explanation: "Layer 3." },
    approved,
  );
  assert.deepEqual(separate.conflicts, []);
  assert.deepEqual(separate.result, { ...approved, explanation: "Layer 3." });
  assert.match(describeChanges(base, approved)[0], /from “Router” to “Switch”/);
});
test("reject invalid positions, duplicate answers, unknown keys, and unsafe redirects", () => {
  for (const q of [
    { ...base, correctAnswers: 2 },
    { ...base, answerOptions: ["X", "X"] },
    { ...base, other: true },
  ])
    assert.ok(checkQuestion(q));
  for (const path of ["//host.example", "/\\evil", "https://example.com"])
    assert.equal(safeReturn(path), "/");
});
test("an identical competing answer correction still reaches the reviewer", () => {
  const same = { ...base, correctAnswers: [1] };
  assert.ok(mergeQuestion(base, same, same).conflicts.length);
});
