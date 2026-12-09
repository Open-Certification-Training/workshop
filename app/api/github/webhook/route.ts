import { createHmac, timingSafeEqual } from "node:crypto";
import { enqueue, pool } from "@/lib/db";
import { bank } from "@/lib/bank/config";
import { env } from "@/lib/env";
export async function POST(req: Request) {
  const secret = env.githubWebhookSecret;
  if (!secret) return new Response("Integration unavailable", { status: 503 });
  const body = await req.text();
  const actual = Buffer.from(req.headers.get("x-hub-signature-256") || "");
  const expected = Buffer.from(
    "sha256=" + createHmac("sha256", secret).update(body).digest("hex"),
  );
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return new Response("Invalid signature", { status: 401 });
  const event = JSON.parse(body);
  if (
    event.repository?.full_name === bank &&
    ["push", "pull_request", "check_suite"].includes(
      req.headers.get("x-github-event") || "",
    )
  )
    await enqueue(pool, "reconcile", {});
  return new Response(null, { status: 202 });
}
