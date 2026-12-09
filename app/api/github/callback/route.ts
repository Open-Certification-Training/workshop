import { Octokit } from "octokit";
import { member } from "@/lib/session";
import { consumeOAuthState, saveCreditProfile } from "@/lib/data/credit";
import { env } from "@/lib/env";
export async function GET(req: Request) {
  const u = await member(),
    url = new URL(req.url);
  if (!u || !(await consumeOAuthState(url.searchParams.get("state"), u.id)))
    return new Response("Account link expired.", { status: 403 });
  const token = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env.githubOAuth.clientId,
      client_secret: env.githubOAuth.clientSecret,
      code: url.searchParams.get("code"),
      redirect_uri: env.appUrl + "/api/github/callback",
    }),
  }).then((r) => r.json());
  if (!token.access_token)
    return new Response("GitHub account connection was declined.", {
      status: 400,
    });
  const octo = new Octokit({ auth: token.access_token }),
    account = (await octo.rest.users.getAuthenticated()).data;
  const records = await octo.paginate(
    octo.rest.users.listEmailsForAuthenticatedUser,
    { per_page: 100 },
  );
  const emails = [
    ...new Set([
      account.id + "+" + account.login + "@users.noreply.github.com",
      ...records.filter((e) => e.verified).map((e) => e.email),
    ]),
  ];
  await saveCreditProfile(u.id, account.login, emails);
  return Response.redirect(new URL("/settings", env.appUrl));
}
