// Verifies the GitHub App and bank repository settings the publishing workflow
// depends on. Run it where the worker's environment is available, for example:
//   kubectl -n certprep exec deploy/workshop-worker -- npm run -s github:check
import { App } from "octokit";
import { bank } from "../lib/bank/config";

const [owner, repo] = bank.split("/");
const results: { level: "ok" | "warn" | "fail"; text: string }[] = [];
const ok = (text: string) => results.push({ level: "ok", text });
const warn = (text: string) => results.push({ level: "warn", text });
const fail = (text: string) => results.push({ level: "fail", text });

const needed: Record<string, "read" | "write"> = {
  contents: "write",
  pull_requests: "write",
  checks: "read",
  statuses: "read",
  administration: "read",
  metadata: "read",
};
const events = ["push", "pull_request", "check_suite"];
const rank = { read: 1, write: 2, admin: 3 } as Record<string, number>;

async function run() {
  const missing = [
    "GITHUB_APP_ID",
    "GITHUB_INSTALLATION_ID",
    "GITHUB_PRIVATE_KEY",
    "GITHUB_WEBHOOK_SECRET",
    "APP_URL",
  ].filter((k) => !process.env[k]);
  if (missing.length) return fail("Missing settings: " + missing.join(", "));
  const app = new App({
    appId: process.env.GITHUB_APP_ID!,
    privateKey: process.env.GITHUB_PRIVATE_KEY!.replaceAll("\\n", "\n"),
  });

  const self = (await app.octokit.request("GET /app")).data!;
  ok(`Authenticated as GitHub App "${self.name}" (${self.html_url})`);

  const hook = (await app.octokit.request("GET /app/hook/config")).data;
  const expected =
    process.env.APP_URL!.replace(/\/$/, "") + "/api/github/webhook";
  if (hook.url !== expected)
    fail(`Webhook URL is ${hook.url || "unset"}; expected ${expected}`);
  else ok("Webhook URL " + expected);
  if (hook.content_type !== "json") fail("Webhook content type must be JSON");
  const deliveries = (
    await app.octokit.request("GET /app/hook/deliveries", { per_page: 10 })
  ).data;
  const failing = deliveries.filter((d) => d.status_code >= 300);
  if (!deliveries.length) warn("No webhook deliveries yet");
  else if (failing.length)
    warn(
      `${failing.length} of the last ${deliveries.length} webhook deliveries failed (latest: ${failing[0].status_code} ${failing[0].event})`,
    );
  else ok(`Last ${deliveries.length} webhook deliveries succeeded`);

  let installation;
  try {
    installation = (
      await app.octokit.request("GET /repos/{owner}/{repo}/installation", {
        owner,
        repo,
      })
    ).data;
  } catch {
    return fail(`The App is not installed on ${bank}`);
  }
  if (String(installation.id) !== process.env.GITHUB_INSTALLATION_ID)
    fail(
      `GITHUB_INSTALLATION_ID is ${process.env.GITHUB_INSTALLATION_ID}; the installation on ${bank} is ${installation.id}`,
    );
  else ok(`Installed on ${bank} (installation ${installation.id})`);
  const granted = installation.permissions as Record<string, string>;
  const short = Object.entries(needed).filter(
    ([k, v]) => (rank[granted[k]] || 0) < rank[v],
  );
  if (short.length)
    fail(
      "Missing App permissions: " +
        short.map(([k, v]) => `${k}:${v}`).join(", ") +
        ". Update the App, then accept the new permissions on the installation.",
    );
  else ok("App permissions are sufficient");
  const absent = events.filter((e) => !installation.events.includes(e));
  if (absent.length) fail("Subscribe the App to events: " + absent.join(", "));
  else ok("Subscribed to " + events.join(", "));

  const api = await app.getInstallationOctokit(installation.id);
  const info = (await api.rest.repos.get({ owner, repo })).data;
  const branch = info.default_branch;
  if (info.allow_merge_commit === false)
    fail("Enable merge commits in the repository's pull request settings");
  else if (info.allow_merge_commit) ok("Merge commits are allowed");
  else warn("Could not read the merge-commit setting");

  try {
    const p = (
      await api.rest.repos.getBranchProtection({ owner, repo, branch })
    ).data;
    const checks = p.required_status_checks;
    if (!checks?.contexts?.length)
      fail(`Require a status check (such as "Quality gate") on ${branch}`);
    else ok("Required checks: " + checks.contexts.join(", "));
    if (checks && !checks.strict)
      fail(`Require branches to be up to date before merging on ${branch}`);
    else if (checks) ok("Branches must be up to date before merging");
    const reviews = p.required_pull_request_reviews;
    const bypass =
      reviews?.bypass_pull_request_allowances?.apps?.map((a) => a?.slug) || [];
    if (reviews?.required_approving_review_count && bypass.includes(self.slug))
      ok(
        `${branch} requires ${reviews.required_approving_review_count} approving review(s); the App may bypass them`,
      );
    else if (reviews?.required_approving_review_count)
      fail(
        `${branch} requires ${reviews.required_approving_review_count} approving GitHub review(s). Workshop reviews happen in the app, so the App cannot merge. Remove the approval requirement or let the App bypass it.`,
      );
    const apps = p.restrictions?.apps?.map((a) => a?.slug) || [];
    if (p.restrictions && !apps.includes(self.slug))
      fail(
        `Push restrictions on ${branch} must include the App "${self.slug}"`,
      );
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 404)
      warn(
        `${branch} has no branch rule. Before merging, the workshop itself requires ${(process.env.REQUIRED_CHECKS || "Quality gate").split(",").join(", ")} to pass on a commit built on the current tip of ${branch}. Other pushes and merges to ${branch} are not gated.`,
      );
    else throw e;
  }

  const schema = JSON.parse(
    Buffer.from(
      (
        (await api.rest.repos.getContent({ owner, repo, path: "schema.json" }))
          .data as { content: string }
      ).content,
      "base64",
    ).toString(),
  );
  if (schema?.$defs?.question?.required?.includes("id"))
    ok(`${branch} stores permanent question IDs`);
  else
    ok(
      `${branch} has no stored IDs; questions are identified by file path and position`,
    );
}

try {
  await run();
} catch (e) {
  fail((e as Error).message);
}
const mark = { ok: "✓", warn: "!", fail: "✗" };
for (const r of results) console.log(`${mark[r.level]} ${r.text}`);
if (results.some((r) => r.level === "fail")) process.exitCode = 1;
