import { getAuth, localDemo, localMail } from "@/lib/auth";
import { safeReturn } from "@/lib/questions";
import { env } from "@/lib/env";
export async function POST(req: Request) {
  const origin = env.appUrl;
  if (!localDemo || req.headers.get("origin") !== origin)
    return new Response("Unavailable", { status: 403 });
  const data = await req.formData(),
    reviewer = data.get("role") === "maintainer";
  const email = reviewer
    ? "maintainer@example.test"
    : "contributor@example.test";
  const link = await localMail.run({ email, url: "" }, async () => {
    await getAuth().api.signInMagicLink({
      headers: req.headers,
      body: {
        email,
        name: reviewer ? "Demo maintainer" : "Demo contributor",
        callbackURL: safeReturn(String(data.get("next") || "/")),
      },
    });
    return localMail.getStore()?.url;
  });
  if (!link) return new Response("Local sign-in unavailable.", { status: 503 });
  return Response.redirect(link, 303);
}
