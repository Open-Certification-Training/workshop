import test from "node:test";
import assert from "node:assert/strict";
import {
  checkBankFile,
  checkNameAndEmail,
  isQuestionShape,
  parseQuestionBody,
  validEmail,
} from "../../lib/validate";
import type { Question } from "../../lib/questions";

const qid = "fd0cae78-bc6d-422a-b036-30c1ecb3abd1";
const draft: Question = {
  id: qid,
  questionText: "",
  answerOptions: ["", ""],
  correctAnswers: [],
};

test("email and display-name checks match the sign-in rules", () => {
  assert.ok(validEmail("someone@example.org"));
  assert.ok(!validEmail("someone@example"));
  assert.ok(!validEmail("some one@example.org"));
  assert.equal(checkNameAndEmail("Ada", "ada@example.org"), "");
  assert.match(checkNameAndEmail("A", "ada@example.org"), /display name/);
  assert.match(
    checkNameAndEmail("ada@example.org", "ada@example.org"),
    /display name/,
  );
  assert.match(checkNameAndEmail("Ada", "not-an-email"), /valid email/);
});

// A plain boolean, so assertions do not narrow the fixture's type.
const shape = (body: unknown, id?: string): boolean =>
  isQuestionShape(body, id);

test("question shape accepts incomplete drafts but rejects wrong types", () => {
  assert.ok(shape(draft, qid));
  assert.ok(shape({ ...draft, correctAnswers: 1, explanation: "x" }, qid));
  assert.ok(!shape(draft, "another-id"));
  assert.ok(!shape(null));
  assert.ok(!shape([draft]));
  assert.ok(!shape({ ...draft, answerOptions: [1, 2] }));
  assert.ok(!shape({ ...draft, correctAnswers: [2] }));
  assert.ok(!shape({ ...draft, correctAnswers: [-1] }));
  assert.ok(!shape({ ...draft, explanation: 3 }));
  assert.ok(!shape({ ...draft, questionText: "x".repeat(60001) }));
});

test("parseQuestionBody separates unreadable data from invalid questions", () => {
  assert.deepEqual(parseQuestionBody(JSON.stringify(draft), qid), {
    body: draft,
  });
  assert.deepEqual(parseQuestionBody("{", qid), {
    error: "Invalid question data.",
  });
  assert.deepEqual(parseQuestionBody("null", qid), {
    error: "Invalid question.",
  });
  assert.deepEqual(
    parseQuestionBody(JSON.stringify({ ...draft, id: "x" }), qid),
    { error: "Invalid question." },
  );
});

test("checkBankFile applies each schema, including after caching", () => {
  const schema = {
    type: "array",
    items: { type: "object", required: ["id"] },
  };
  checkBankFile(schema, [draft]);
  checkBankFile(structuredClone(schema), [draft]);
  assert.throws(
    () =>
      checkBankFile(schema, [
        { ...draft, id: undefined } as unknown as Question,
      ]),
    /Bank schema rejected/,
  );
  checkBankFile({ type: "array" }, [
    { ...draft, id: undefined } as unknown as Question,
  ]);
});
