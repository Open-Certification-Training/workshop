import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMessage,
  clip,
  discussionAudience,
  excerpt,
  selectRecipients,
  submissionAudience,
  type NotificationEvent,
  type Person,
  type Subject,
} from "../../lib/notifications";
import { ProposalStatus } from "../../lib/proposals";

const person = (id: string, optedOut = false): Person => ({
  id,
  name: "Person " + id,
  email: id + "@example.org",
  optedOut,
});
const ada = person("ada"),
  bo = person("bo"),
  cy = person("cy"),
  quiet = person("quiet", true);
const pid = "fd0cae78-bc6d-422a-b036-30c1ecb3abd1";
const subject: Subject = {
  appUrl: "https://workshop.example.org",
  proposal: pid,
  qid: "q-1",
  questionText: "Which tool tests a cable for continuity?",
  correction: false,
};

test("recipients exclude the actor, opted-out accounts and duplicates", () => {
  assert.deepEqual(
    selectRecipients([ada, bo, ada, quiet, cy], "bo").map((p) => p.id),
    ["ada", "cy"],
  );
  assert.deepEqual(
    selectRecipients([ada], null).map((p) => p.id),
    ["ada"],
  );
  assert.deepEqual(selectRecipients([{ ...ada, email: "" }], null), []);
});

test("new questions go to reviewers and maintainers, corrections to maintainers", () => {
  assert.deepEqual(
    submissionAudience(true, [bo], [ada]).map((p) => p.id),
    ["ada", "bo"],
  );
  assert.deepEqual(
    submissionAudience(false, [bo], [ada]).map((p) => p.id),
    ["ada"],
  );
  // A maintainer submitting their own correction is not told about it.
  assert.deepEqual(
    selectRecipients(submissionAudience(false, [bo], [ada]), "ada"),
    [],
  );
});

test("a comment reaches the proposal author and earlier participants, not the commenter", () => {
  const audience = discussionAudience(ada, [bo, cy, ada]);
  assert.deepEqual(
    selectRecipients(audience, "cy").map((p) => p.id),
    ["ada", "bo"],
  );
  assert.deepEqual(
    selectRecipients(discussionAudience(undefined, [bo]), "bo"),
    [],
  );
});

test("decision messages carry the outcome and the reviewer's feedback", () => {
  const event = (
    decision: ProposalStatus,
  ): Extract<NotificationEvent, { kind: "decision" }> => ({
    kind: "decision",
    proposal: pid,
    decision,
    note: "Cite the vendor manual.\nThe second option is ambiguous.",
    actorId: "bo",
    actorName: "Bo",
  });
  const changes = buildMessage(
    event(ProposalStatus.ChangesRequested),
    subject,
    ada,
  );
  assert.equal(changes.to, "ada@example.org");
  assert.match(changes.subject, /^Changes requested: “Which tool/);
  assert.match(changes.text, /Bo requested changes to your new question/);
  assert.match(
    changes.text,
    /> Cite the vendor manual\.\n> The second option is ambiguous\./,
  );
  assert.ok(changes.text.includes(`${subject.appUrl}/proposals/${pid}`));
  assert.ok(changes.text.includes(`${subject.appUrl}/settings`));
  assert.match(
    buildMessage(event(ProposalStatus.Declined), subject, ada).subject,
    /^Declined:/,
  );
  const approved = buildMessage(
    { ...event(ProposalStatus.Approved), note: "" },
    { ...subject, correction: true },
    ada,
  );
  assert.match(approved.subject, /^Approved:/);
  assert.match(approved.text, /approved your correction/);
  assert.doesNotMatch(approved.text, /Feedback/);
});

test("an automatic return names the workshop", () => {
  const m = buildMessage(
    {
      kind: "decision",
      proposal: pid,
      decision: ProposalStatus.ChangesRequested,
      note: "Published content changed.",
      actorId: null,
      actorName: "Question Workshop",
    },
    subject,
    ada,
  );
  assert.match(m.text, /Question Workshop requested changes/);
});

test("the published message links to the published question", () => {
  const m = buildMessage({ kind: "published", proposal: pid }, subject, ada);
  assert.match(m.subject, /^Published:/);
  assert.ok(m.text.includes("https://workshop.example.org/questions/q-1"));
});

test("submission messages point reviewers at the proposal", () => {
  const event: NotificationEvent = {
    kind: "submitted",
    proposal: pid,
    actorId: "ada",
  };
  const original = buildMessage(event, subject, bo);
  assert.match(original.subject, /^New question to review:/);
  assert.ok(original.text.includes("/review-queue"));
  const correction = buildMessage(event, { ...subject, correction: true }, bo);
  assert.match(correction.subject, /^Correction to review:/);
  assert.ok(!correction.text.includes("/review-queue"));
});

test("comment messages quote the comment and link to the discussion", () => {
  const onProposal: NotificationEvent = {
    kind: "comment",
    qid: null,
    proposal: pid,
    actorId: "cy",
    actorName: "Cy",
    body: "Is option C still current?",
  };
  const proposalSubject = { ...subject, proposalAuthorId: "ada" };
  const toAuthor = buildMessage(onProposal, proposalSubject, ada);
  assert.match(toAuthor.text, /Cy commented on your proposal/);
  assert.match(toAuthor.text, /> Is option C still current\?/);
  assert.ok(toAuthor.text.includes(`/proposals/${pid}`));
  assert.match(
    buildMessage(onProposal, proposalSubject, bo).text,
    /a proposal discussion you took part in/,
  );
  const onQuestion = buildMessage(
    { ...onProposal, qid: "q-1", proposal: null },
    { ...subject, proposal: undefined },
    bo,
  );
  assert.ok(onQuestion.text.includes("/questions/q-1"));
  assert.match(onQuestion.text, /a question discussion you took part in/);
});

test("excerpts are one shortened line; clips keep line breaks", () => {
  assert.equal(excerpt("a\n  b", 10), "a b");
  assert.equal(excerpt("x".repeat(70), 10), "x".repeat(9) + "…");
  assert.equal(clip("a\nb", 10), "a\nb");
  assert.equal(clip("abcdef", 4), "abc…");
});
