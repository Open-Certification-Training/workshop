import assert from "node:assert/strict";
import test from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";

test("Google callbacks preserve account identity and require mailbox proof for external addresses", async (t) => {
  process.env.WORKSHOP_LOCAL = "1";
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  process.env.GOOGLE_CLIENT_ID = "workshop-test.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "fixture-only";
  const origin = "http://localhost:3101";
  process.env.APP_URL = origin;
  process.env.BETTER_AUTH_SECRET =
    "only-used-by-the-isolated-in-memory-auth-test";
  const { getAuth, localMail } = await import("../../lib/auth");
  const auth = betterAuth({
    ...getAuth().options,
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification: [],
    }),
  });
  const { socialProviders } = await auth.$context;
  const provider = socialProviders.find((p) => p.id === "google")!;
  let email = "existing@gmail.com";
  let subject = "google-account-1";
  let hostedDomain: string | undefined;
  t.mock.method(provider, "validateAuthorizationCode", async () => ({
    accessToken: "fixture",
  }));
  t.mock.method(provider, "getUserInfo", async () => ({
    user: { email, emailVerified: true, name: "Google Name" },
    data: {
      sub: subject,
      email,
      email_verified: true,
      hd: hostedDomain,
    },
  }));
  async function emailSignIn(name: string) {
    const link = await localMail.run({ email, url: "" }, async () => {
      await auth.api.signInMagicLink({
        body: { name, email, callbackURL: "/settings" },
        headers: new Headers(),
      });
      return localMail.getStore()!.url;
    });
    return auth.handler(new Request(link));
  }
  const cookies = (response: Response, elapsedSeconds = 0) =>
    response.headers
      .getSetCookie()
      .filter((c) => {
        const maxAge = /;\s*Max-Age=(\d+)/i.exec(c);
        return !maxAge || Number(maxAge[1]) > elapsedSeconds;
      })
      .map((c) => c.split(";")[0])
      .join("; ");

  async function oauth(
    path = "/sign-in/social",
    cookie = "",
    elapsedSeconds = 0,
  ) {
    const start = await auth.handler(
      new Request(origin + "/api/auth" + path, {
        method: "POST",
        headers: { "content-type": "application/json", origin, cookie },
        body: JSON.stringify({
          provider: "google",
          callbackURL: "/editor",
          errorCallbackURL: "/sign-in",
          disableRedirect: true,
        }),
      }),
    );
    assert.equal(start.status, 200);
    const state = new URL((await start.json()).url).searchParams.get("state")!;
    const callback = new URL("/api/auth/callback/google", origin);
    callback.search = new URLSearchParams({
      state,
      code: "fixture-code",
    }).toString();
    t.mock.timers.tick(elapsedSeconds * 1000);
    return auth.handler(
      new Request(callback, {
        headers: {
          cookie: [cookie, cookies(start, elapsedSeconds)]
            .filter(Boolean)
            .join("; "),
        },
      }),
    );
  }
  const session = async (response: Response) =>
    auth.api.getSession({
      headers: new Headers({ cookie: cookies(response) }),
    });
  const existing = (await session(await emailSignIn("Existing public name")))!
    .user;
  const signedIn = await oauth("/sign-in/social", "", 8 * 60);
  assert.equal(signedIn.headers.get("location"), "/editor");
  assert.equal((await session(signedIn))?.user.id, existing.id);
  assert.equal((await session(signedIn))?.user.name, existing.name);

  const expired = await oauth("/sign-in/social", "", 11 * 60);
  assert.match(
    expired.headers.get("location")!,
    /^\/sign-in\?error=state_mismatch/,
  );
  assert.equal(await session(expired), null);

  subject = "google-account-2";
  hostedDomain = "school.example";
  email = "teacher@school.example";
  const newAccount = (await session(await oauth()))!.user;
  assert.equal(newAccount.email, email);
  assert.equal(newAccount.emailVerified, true);
  assert.equal((await session(await oauth()))?.user.id, newAccount.id);

  subject = "google-account-3";
  hostedDomain = undefined;
  email = "reviewer@example.test";
  const blocked = await oauth();
  assert.match(blocked.headers.get("location")!, /verify_mailbox_first/);
  assert.equal(await session(blocked), null);

  // A verified email session can explicitly connect its matching Google account.
  const verified = await emailSignIn("Mailbox owner");
  const mailboxOwner = (await session(verified))!.user;
  assert.match(
    (await oauth()).headers.get("location")!,
    /verify_mailbox_first/,
  );
  assert.equal(
    (await oauth("/link-social", cookies(verified))).headers.get("location"),
    "/editor",
  );
  assert.equal((await session(await oauth()))?.user.id, mailboxOwner.id);
});
