import { randomBytes } from "node:crypto";
import { member } from "@/lib/session";
import { createOAuthState } from "@/lib/data/credit";
import { env } from "@/lib/env";
export async function GET() {
  const u = await member(),
    id = env.githubOAuth.clientId;
  if (!u || !id)
    return new Response("GitHub account linking is unavailable.", {
      status: 403,
    });
  const token = randomBytes(32).toString("hex");
  await createOAuthState(token, u.id);
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: id,
    scope: "user:email",
    state: token,
    redirect_uri: env.appUrl + "/api/github/callback",
  }).toString();
  return Response.redirect(url);
}
