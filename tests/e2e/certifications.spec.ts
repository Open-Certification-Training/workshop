import { test, expect, type Page } from "@playwright/test";
import { Pool } from "pg";

const db = new Pool({
  connectionString:
    "postgres://workshop:local-workshop@127.0.0.1:55437/postgres",
});
test.afterAll(async () => {
  // Leave the demo contributor able to contribute for the tests that follow.
  await db.query(
    `insert into certifications(id,user_id,name,kind,url,status,verified_by,reviewed)
     select gen_random_uuid(),id,'CompTIA Network+ (local demo)','link','https://www.credential.net/demo','Verified','e2e',now()
     from "user" u where email='contributor@example.test'
     and not exists(select 1 from certifications c where c.user_id=u.id and c.status<>'Rejected')`,
  );
  await db.end();
});

async function login(page: Page, role: string) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try " + role }).click();
  await expect(page.getByRole("link", { name: "Demo " + role })).toBeVisible();
}

test("a contributor proves a certification before contributing and a maintainer verifies it", async ({
  browser,
}) => {
  const contributor = await browser.newPage();
  await login(contributor, "contributor");
  // Start as an account without proof, as a new sign-up would.
  await db.query(
    `delete from certifications where user_id=(select id from "user" where email='contributor@example.test')`,
  );
  // The seeded demo proof is only added when an account has none, so add a
  // rejected one to keep the account without a usable proof.
  await db.query(
    `insert into certifications(id,user_id,name,kind,url,status)
     select gen_random_uuid(),id,'Old proof','link','https://eu.badgr.com/old','Rejected'
     from "user" where email='contributor@example.test'`,
  );

  // The editor sends an account without a usable proof to the sign-up step.
  await contributor.goto("/editor");
  await expect(contributor).toHaveURL(/\/certifications\?step=sign-up/);
  await expect(
    contributor.getByRole("heading", { name: "Show your certifications" }),
  ).toBeVisible();
  await expect(
    contributor.getByText("Add a certification to continue"),
  ).toBeVisible();

  // Badge links from unknown hosts are refused.
  await contributor
    .getByLabel("Certification", { exact: true })
    .fill("CompTIA Network+");
  await contributor
    .getByRole("textbox", { name: "Badge link" })
    .fill("https://example.com/badge");
  await contributor.getByRole("button", { name: "Add certification" }).click();
  await expect(contributor.locator("form [role=alert]")).toContainText(
    "Credly, Accredible",
  );

  // A known badge host is accepted and waits for a maintainer.
  await contributor
    .getByRole("textbox", { name: "Badge link" })
    .fill("https://www.credential.net/e2e-badge");
  await contributor.getByRole("button", { name: "Add certification" }).click();
  await expect(contributor.getByText("credential.net badge")).toBeVisible();
  await expect(contributor.getByText("Awaiting check")).toBeVisible();

  // A PDF certificate is uploaded too.
  await contributor
    .getByLabel("Certification", { exact: true })
    .fill("CompTIA Security+");
  await contributor
    .getByRole("radio", { name: "Upload a PDF certificate" })
    .check();
  await contributor.locator("#cert-file").setInputFiles({
    name: "security-plus.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% e2e certificate\n"),
  });
  await contributor.getByRole("button", { name: "Add certification" }).click();
  const pdfLink = contributor.getByRole("link", { name: /security-plus\.pdf/ });
  await expect(pdfLink).toBeVisible();
  const href = (await pdfLink.getAttribute("href"))!;

  // Continue leads back to the editor.
  await contributor.getByRole("link", { name: "Continue" }).click();
  await expect(contributor).toHaveURL(/\/editor/);

  // The owner can open the PDF; a signed-out visitor cannot.
  const own = await contributor.request.get(href);
  expect(own.status()).toBe(200);
  expect(own.headers()["content-type"]).toBe("application/pdf");
  const stranger = await browser.newContext();
  expect((await stranger.request.get(href)).status()).toBe(401);
  await stranger.close();

  // A maintainer verifies the PDF and rejects the badge with a note.
  const maintainer = await browser.newPage();
  await login(maintainer, "maintainer");
  await maintainer.goto("/certifications/review");
  expect((await maintainer.request.get(href)).status()).toBe(200);
  const pdfItem = maintainer
    .getByRole("listitem")
    .filter({ hasText: "CompTIA Security+" });
  await pdfItem.getByRole("button", { name: "Verify" }).click();
  await expect(pdfItem).toHaveCount(0);
  const badgeItem = maintainer
    .getByRole("listitem")
    .filter({ hasText: "credential.net badge" });
  await badgeItem
    .getByLabel(/Note to the contributor/)
    .fill("Badge page not found.");
  await badgeItem.getByRole("button", { name: "Reject" }).click();
  await expect(badgeItem).toHaveCount(0);

  await contributor.goto("/certifications");
  const verified = contributor
    .getByRole("listitem")
    .filter({ hasText: "CompTIA Security+" });
  await expect(verified.getByText("Verified")).toBeVisible();
  await expect(contributor.getByText("Badge page not found.")).toBeVisible();

  // The contributor can still contribute with the verified proof.
  await contributor.goto("/editor");
  await expect(contributor).toHaveURL(/\/editor/);
  await maintainer.close();
  await contributor.close();
});
