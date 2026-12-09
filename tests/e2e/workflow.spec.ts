import { test, expect, type Page } from "@playwright/test";
import { Pool } from "pg";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rename } from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
const db = new Pool({
  connectionString:
    "postgres://workshop:local-workshop@127.0.0.1:55437/postgres",
});
test.afterAll(() => db.end());
async function login(page: Page, role: string) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try " + role }).click();
  await expect(page.getByRole("link", { name: "Demo " + role })).toBeVisible();
}
test("public leaderboard counts publications by account and shares tied ranks", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "Leaderboard" }).click();
  await expect(nav.getByRole("link", { name: "Leaderboard" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("heading", { name: "No published contributions yet" }),
  ).toBeVisible();

  const author = randomUUID(),
    other = randomUUID(),
    third = randomUUID();
  try {
    await db.query(
      `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
       values ($1, 'Alex', 'private-leaderboard@example.test', true, now(), now())`,
      [author],
    );
    await db.query(
      `insert into proposals(id, qid, author_id, author_name, base_sha, body, path, status)
       select gen_random_uuid(), 'test-question', uid, display_name, base, '{}'::jsonb, 'test.json', state
       from (values
         ($1::text, 'Former name', null, 'Published'), ($1, 'Former name', 'base', 'Published'),
         ($1, 'Former name', null, 'Draft'), ($1, 'Former name', null, 'Approved'),
         ($2::text, 'Blair', 'base', 'Published'), ($2, 'Blair', 'base', 'Published'),
         ($3::text, 'Alex', null, 'Published')
       ) as fixtures(uid, display_name, base, state)`,
      [author, other, third],
    );
    await page.reload();
    const results = page.getByRole("table", {
      name: "All-time contributor rankings",
    });
    const entries = results.locator("tbody tr");
    await expect(entries).toHaveCount(3);
    await expect(entries.nth(0).locator("th,td")).toHaveText([
      "1",
      /Alex.*1 new question · 1 edit/,
      "2",
    ]);
    await expect(entries.nth(1).locator("th,td")).toHaveText([
      "1",
      /Blair.*0 new questions · 2 edits/,
      "2",
    ]);
    await expect(entries.nth(2).locator("th,td")).toHaveText([
      "3",
      /Alex.*1 new question · 0 edits/,
      "1",
    ]);
    await expect(page.locator("body")).not.toContainText(
      "private-leaderboard@example.test",
    );
  } finally {
    await db.query("delete from proposals where author_id=any($1::text[])", [
      [author, other, third],
    ]);
    await db.query('delete from "user" where id=$1', [author]);
  }
});
test("phone contributor and maintainer workflow, competing edit, credit, direct move and retirement", async ({
  browser,
  page,
}) => {
  const reviewer = await browser.newContext(),
    maintainer = await reviewer.newPage();
  await login(page, "contributor");
  await login(maintainer, "maintainer");
  await page.goto("/");
  await page.getByRole("link", { name: /Network\+ N10-009/ }).click();
  await expect(
    page.getByRole("heading", { name: "15 questions" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Objective 5\.1/ })
    .first()
    .click();
  await page.waitForURL("**/questions/*");
  const questionUrl = page.url(),
    qid = questionUrl.split("/").pop()!;
  await page.getByLabel("Add a comment").fill("The wording could be clearer.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await page
    .getByRole("link", { name: "Suggest an edit from this comment" })
    .click();
  const previous = await page.getByLabel("Question wording").inputValue();
  await page
    .getByLabel("Question wording")
    .fill(previous + " Consider the documented symptoms.");
  await page.getByRole("button", { name: "Move choice 1 down" }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByText("Answer choices reordered.")).toBeVisible();
  await page
    .getByLabel("Rationale for the reviewer")
    .fill("Clarify which evidence the learner has.");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Continue draft" }),
  ).toBeVisible();
  const proposalUrl = page.url();
  const visitor = await browser.newPage();
  const response = await visitor.goto(proposalUrl);
  expect(response?.status()).toBe(404);
  await visitor.close();
  await page.getByRole("link", { name: "Continue draft" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  await maintainer.goto(proposalUrl);
  await maintainer
    .getByLabel("Review feedback")
    .fill("Please add an explanation.");
  await maintainer.getByRole("button", { name: "Request changes" }).click();
  await page.reload();
  await page.getByRole("link", { name: "Revise proposal" }).click();
  await page
    .getByLabel("Answer explanation")
    .fill("The available observations narrow the cause.");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  await page.goto(questionUrl);
  await page
    .getByRole("link", { name: "Suggest an edit", exact: true })
    .click();
  await page
    .getByLabel("Question wording")
    .fill(previous + " Examine the cabling first.");
  await page
    .getByLabel("Rationale for the reviewer")
    .fill("Another proposed wording.");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  const competing = page.url();
  await db.query(
    'insert into credit_profiles(uid,login,emails,selected) select id,$1,$2,$3 from "user" where email=$4',
    [
      "local-author",
      ["123+local-author@users.noreply.github.com"],
      "123+local-author@users.noreply.github.com",
      "contributor@example.test",
    ],
  );
  await page.goto(proposalUrl);
  await page.getByRole("button", { name: /Use local-author/ }).click();
  await expect(
    page.getByRole("button", { name: "Remove credit" }),
  ).toBeVisible();
  await maintainer.goto(proposalUrl);
  await maintainer
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await expect(
    maintainer.getByText("Published", { exact: true }).first(),
  ).toBeVisible({ timeout: 35000 });
  const bank = join(process.env.WORKSHOP_TEST_DIR!, "origin.git");
  const git = (...args: string[]) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  expect(git("--git-dir", bank, "log", "-1", "--format=%B")).toContain(
    "Co-authored-by: local-author <123+local-author@users.noreply.github.com>",
  );
  await maintainer.goto(competing);
  await expect(
    maintainer.getByRole("heading", { name: "Newer published version" }),
  ).toBeVisible();
  const approve = maintainer.getByRole("button", {
    name: "Approve",
    exact: true,
  });
  if (await approve.count()) {
    await approve.click();
    await expect(
      maintainer.getByText(/Published content changed\. Request a revision/),
    ).toBeVisible();
  }
  await page.goto(questionUrl);
  await expect(
    page
      .getByRole("paragraph")
      .filter({ hasText: "The wording could be clearer." }),
  ).toBeVisible();
  await page.getByRole("link", { name: /^Revision [0-9a-f]/ }).click();
  await expect(page.getByText(previous, { exact: true })).toBeVisible();
  const checkout = await mkdtemp(join(tmpdir(), "qw-move-"));
  git("clone", bank, checkout);
  const q = (
      await db.query("select path,body from questions where qid=$1", [qid])
    ).rows[0],
    segments = q.path.split("/");
  segments[3] = "5.9-Updated-Objective";
  const dest = segments.join("/");
  await mkdir(dirname(join(checkout, dest)), { recursive: true });
  await rename(join(checkout, q.path), join(checkout, dest));
  async function commit(msg: string) {
    git("-C", checkout, "add", ".");
    git(
      "-C",
      checkout,
      "-c",
      "user.name=Fixture maintainer",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "-m",
      msg,
    );
    git("-C", checkout, "push", "origin", "main");
    await db.query(
      "select graphile_worker.add_job('reconcile',queue_name=>'bank')",
    );
  }
  await commit("Move question to a different objective");
  await expect
    .poll(
      async () =>
        (await db.query("select path from questions where qid=$1", [qid]))
          .rows[0].path,
    )
    .toBe(dest);
  const count = async () =>
    (await db.query("select count(*) from revisions where qid=$1", [qid]))
      .rows[0].count;
  const before = await count();
  await db.query(
    "select graphile_worker.add_job('reconcile',queue_name=>'bank')",
  );
  expect(await count()).toBe(before);
  await page.goto(questionUrl);
  await expect(page.getByText(/Moved from/)).toBeVisible();
  await page.goto("/editor");
  await page.getByLabel("Exam objective").selectOption({ index: 1 });
  await page
    .getByLabel("Question wording")
    .fill("Which tool tests reachability?");
  await page
    .getByRole("textbox", { name: "Choice 1", exact: true })
    .fill("Ping");
  await page
    .getByRole("textbox", { name: "Choice 2", exact: true })
    .fill("Clock");
  await page.getByLabel("Choice 1 is correct").check();
  await page
    .getByLabel("Rationale for the reviewer")
    .fill("Basic diagnostic knowledge.");
  await page.getByRole("button", { name: "Learner preview" }).click();
  await page.getByText("Reveal correct answer").click();
  await expect(page.getByText("Ping", { exact: true }).last()).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  await maintainer
    .getByRole("link", { name: "Review queue", exact: true })
    .click();
  await maintainer
    .getByRole("link", { name: /Which tool tests reachability/ })
    .click();
  await expect(maintainer).toHaveURL(page.url());
  await maintainer
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await expect(
    maintainer.getByText("Published", { exact: true }).first(),
  ).toBeVisible({ timeout: 35000 });
  await maintainer
    .getByRole("link", { name: "Open published question" })
    .click();
  await expect(
    maintainer
      .getByText("Which tool tests reachability?", { exact: true })
      .first(),
  ).toBeVisible();
  git("-C", checkout, "pull", "--ff-only");
  git("-C", checkout, "rm", dest);
  await commit("Retire the question");
  await expect
    .poll(
      async () =>
        (await db.query("select retired from questions where qid=$1", [qid]))
          .rows[0].retired,
    )
    .toBe(true);
  await page.goto(questionUrl);
  await expect(page.getByText(/Retired on/)).toBeVisible();
  await expect(
    page
      .getByRole("paragraph")
      .filter({ hasText: "The wording could be clearer." }),
  ).toBeVisible();
  await reviewer.close();
});

test("a verified reviewer can decline and approve new questions from another author", async ({
  page,
  browser,
}) => {
  const author = await browser.newPage();
  await page.goto("/review-queue");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await login(page, "contributor");
  await page.goto("/review-queue");
  await expect(
    page.getByRole("heading", { name: "Reviewer access required" }),
  ).toBeVisible();
  await login(author, "maintainer");

  async function submitQuestion(wording: string) {
    await author.goto("/editor");
    await author.getByLabel("Exam objective").selectOption({ index: 1 });
    await author.getByLabel("Question wording").fill(wording);
    await author
      .getByRole("textbox", { name: "Choice 1", exact: true })
      .fill("DNS");
    await author
      .getByRole("textbox", { name: "Choice 2", exact: true })
      .fill("NTP");
    await author.getByLabel("Choice 1 is correct").check();
    await author
      .getByLabel("Rationale for the reviewer")
      .fill("Check service identification.");
    await author.getByRole("button", { name: "Submit for review" }).click();
    await expect(author.getByText("Submitted", { exact: true })).toBeVisible();
    await expect(
      author.getByRole("button", { name: "Approve", exact: true }),
    ).toHaveCount(0);
    return author.url();
  }
  const first = "Which service does a client need?",
    second = "Which service translates domain names into IP addresses?";
  const firstUrl = await submitQuestion(first);
  const secondUrl = await submitQuestion(second);
  await author.goto("/review-queue");
  await expect(
    author.getByRole("heading", { name: "Review queue", exact: true }),
  ).toBeVisible();
  await expect(
    author.getByRole("link", { name: new RegExp(first) }),
  ).toHaveCount(0);
  await page.goto(firstUrl);
  await expect(
    page.getByRole("button", { name: "Decline", exact: true }),
  ).toHaveCount(0);

  await author.goto("/settings");
  await author.getByLabel("Reviewer email").fill("contributor@example.test");
  await author.getByRole("button", { name: "Grant reviewer access" }).click();
  const remove = author.getByRole("button", {
    name: "Remove reviewer access for Demo contributor",
  });
  await expect(remove).toBeVisible();
  await page.goto("/review-queue");
  const pending = page.getByRole("region", {
    name: "Proposals awaiting review",
  });
  const questions = pending.getByRole("link");
  await expect(questions).toHaveCount(2);
  await expect(questions.first()).toContainText(first);
  await expect(questions.last()).toContainText(second);
  await questions.first().click();
  await page.getByRole("button", { name: "Decline", exact: true }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Give the contributor a reason." }),
  ).toBeVisible();
  const feedback = "Specify the task the client needs to perform.";
  await page.getByLabel("Review feedback").fill(feedback);
  await page.getByRole("button", { name: "Decline", exact: true }).click();
  await expect(
    page.getByText("Declined", { exact: true }).first(),
  ).toBeVisible();
  await author.goto(firstUrl);
  await expect(author.getByText(feedback, { exact: true })).toBeVisible();
  const declined = await db.query(
    `select r.actor_id=u.id as attributed,
    exists(select 1 from questions q where q.qid=p.qid) as published
    from proposals p join reviews r on r.proposal=p.id join "user" u on u.email=$2
    where p.id=$1 and r.event='Declined'`,
    [firstUrl.split("/").pop(), "contributor@example.test"],
  );
  expect(declined.rows).toEqual([{ attributed: true, published: false }]);
  await page.getByRole("link", { name: "Back to review queue" }).click();
  await expect(questions).toHaveCount(1);
  await questions.click();
  await expect(page).toHaveURL(secondUrl);
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Open published question" }),
  ).toBeVisible({ timeout: 35000 });
  await page.getByRole("link", { name: "Back to review queue" }).click();
  await expect(
    page.getByRole("heading", { name: "No proposals awaiting your review" }),
  ).toBeVisible();
  await author.goto("/settings");
  await remove.click();
  await expect(author.getByText("Reviewer access removed.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Reviewer access required" }),
  ).toBeVisible();
  await author.close();
});

// Adds a question and retires it again, so the bank's question count is
// unchanged for the other specs.
test("a contributor proposes retiring a question and a maintainer approves it", async ({
  browser,
  page,
}) => {
  const other = await browser.newContext(),
    maintainer = await other.newPage();
  await login(page, "contributor");
  await login(maintainer, "maintainer");

  const wording = "Which command shows the route to a host for retirement?";
  await page.goto("/editor");
  await page.getByLabel("Exam objective").selectOption({ index: 1 });
  await page.getByLabel("Question wording").fill(wording);
  await page
    .getByRole("textbox", { name: "Choice 1", exact: true })
    .fill("traceroute");
  await page
    .getByRole("textbox", { name: "Choice 2", exact: true })
    .fill("hostname");
  await page.getByLabel("Choice 1 is correct").check();
  await page
    .getByLabel("Rationale for the reviewer")
    .fill("Covers path diagnosis.");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  await maintainer.goto(page.url());
  await maintainer
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await maintainer
    .getByRole("link", { name: "Open published question" })
    .click({ timeout: 35000 });
  await maintainer.waitForURL("**/questions/*");
  const questionUrl = maintainer.url(),
    qid = questionUrl.split("/").pop()!;
  const { path } = (
    await db.query("select path from questions where qid=$1", [qid])
  ).rows[0];

  // An open correction blocks the retirement.
  await page.goto(questionUrl);
  await page
    .getByRole("link", { name: "Suggest an edit", exact: true })
    .click();
  await page.getByLabel("Question wording").fill(wording + " Pick one.");
  await page
    .getByLabel("Rationale for the reviewer")
    .fill("Clarify the instruction.");
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText("Submitted", { exact: true })).toBeVisible();
  const correction = page.url();
  await page.goto(questionUrl);
  await page.getByText("Propose retiring this question").click();
  await page
    .getByLabel("Reason for retirement")
    .fill("Duplicates the traceroute question in objective 5.5.");
  await page
    .getByRole("button", { name: "Submit retirement for review" })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Other open proposals" }),
  ).toBeVisible();

  await maintainer.goto(correction);
  await maintainer
    .getByLabel("Review feedback")
    .fill("This question is being retired.");
  await maintainer
    .getByRole("button", { name: "Decline", exact: true })
    .click();
  await expect(
    maintainer.getByText("Declined", { exact: true }).first(),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Submit retirement for review" })
    .click();
  await page.waitForURL("**/proposals/*");
  await expect(page.getByRole("heading", { name: "Retirement" })).toBeVisible();
  await expect(
    page.getByText("This proposal asks to remove the question"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Revise proposal" })).toHaveCount(
    0,
  );
  const retirement = page.url();
  await page.goto(questionUrl);
  await expect(
    page.getByRole("link", { name: "awaiting review" }),
  ).toBeVisible();

  await maintainer.goto(retirement);
  await expect(maintainer.getByText("Removed from the bank")).toBeVisible();
  await expect(maintainer.getByText(`Removed from ${path}.`)).toBeVisible();
  await maintainer
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await expect(
    maintainer.getByText("Published", { exact: true }).first(),
  ).toBeVisible({ timeout: 35000 });
  await expect(
    maintainer.getByText("This question was removed from the bank."),
  ).toBeVisible();
  expect(
    (await db.query("select retired from questions where qid=$1", [qid]))
      .rows[0].retired,
  ).toBe(true);

  // The question was its file's only one, so the file is gone.
  const bank = join(process.env.WORKSHOP_TEST_DIR!, "origin.git");
  const git = (...args: string[]) =>
    execFileSync("git", ["--git-dir", bank, ...args], {
      encoding: "utf8",
    }).trim();
  expect(git("ls-tree", "main", "--", path)).toBe("");
  expect(git("log", "-1", "--format=%s", "main")).toBe("Retire: " + wording);

  await page.goto(questionUrl);
  await expect(page.getByText(/Retired on/)).toBeVisible();
  await expect(page.getByText("Retirement ·")).toBeVisible();
  await expect(page.getByText("Propose retiring this question")).toHaveCount(0);
  await other.close();
});
