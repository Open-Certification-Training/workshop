import { expect, test } from "@playwright/test";

test("Google sign-in preserves the requested editor on cancellation", async ({
  page,
  baseURL,
}) => {
  const destination = "/editor?question=12a26615-d4cb-56fa-aecf-003c94c4f8bf";
  await page.route("https://accounts.google.com/**", async (route) => {
    const cookies = await page.context().cookies(baseURL);
    const stateCookie = cookies.find(
      (cookie) => cookie.name === "better-auth.state",
    );
    expect(stateCookie?.httpOnly).toBe(true);
    expect(stateCookie!.expires - Date.now() / 1000).toBeGreaterThan(8 * 60);
    const request = new URL(route.request().url());
    expect(request.pathname).toBe("/o/oauth2/v2/auth");
    expect(request.searchParams.get("client_id")).toBe(
      "workshop-test.apps.googleusercontent.com",
    );
    expect(request.searchParams.get("code_challenge_method")).toBe("S256");
    expect(request.searchParams.get("scope")?.split(" ").sort()).toEqual([
      "email",
      "openid",
      "profile",
    ]);
    expect(request.searchParams.get("redirect_uri")).toBe(
      baseURL + "/api/auth/callback/google",
    );
    const state = request.searchParams.get("state");
    expect(state).toBeTruthy();
    const callback = new URL(request.searchParams.get("redirect_uri")!);
    callback.searchParams.set("state", state!);
    callback.searchParams.set("error", "access_denied");
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });
  await page.goto(destination);
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Google sign-in was canceled." }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe(destination);
  await expect(
    page.getByRole("button", { name: "Send sign-in link" }),
  ).toBeVisible();
});

test("an expired Google callback opens the sign-in page for a fresh attempt", async ({
  page,
}) => {
  await page.goto("/api/auth/callback/google");
  await expect(page).toHaveURL(/\/sign-in\?error=state_not_found/);
  await expect(
    page.getByRole("alert").filter({ hasText: "Start again in this browser." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeVisible();
});
