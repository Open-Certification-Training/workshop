import { test, expect } from "@playwright/test";

test("a confirmed account adds a passkey and signs in with it", async ({
  page,
  context,
}) => {
  // A virtual platform authenticator stands in for Touch ID or Windows Hello.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  );

  // The sign-up form sends a confirmation link.
  await page.goto("/sign-up");
  await page.getByLabel("Public display name").fill("Passkey tester");
  await page.getByLabel("Email address").fill("passkey@example.test");
  await page.getByRole("button", { name: "Send confirmation link" }).click();
  await expect(page.locator("main").getByRole("status")).toContainText(
    "confirmation link was written to the local server terminal",
  );

  // Arrive at the passkey step with a confirmed address, as the link does.
  await page.goto(
    "/sign-in?next=" + encodeURIComponent("/sign-up?step=passkey"),
  );
  await page.getByRole("button", { name: "Try contributor" }).click();
  await expect(
    page.getByRole("heading", { name: "Create a passkey" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create passkey" }).click();
  await expect(page).toHaveURL(/\/$/);
  const { credentials } = await cdp.send("WebAuthn.getCredentials", {
    authenticatorId,
  });
  expect(credentials).toHaveLength(1);
  expect(credentials[0].isResidentCredential).toBe(true);

  // Signed out, the passkey alone signs back in to the same account.
  await context.clearCookies();
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("link", { name: /Demo contributor/ }),
  ).toBeVisible();

  // A signed-in account with a passkey skips sign-up.
  await page.goto("/sign-up");
  await expect(page).toHaveURL(/\/$/);
});
