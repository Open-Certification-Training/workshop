// Creates the Question Workshop GitHub App from a manifest and records its
// credentials. An owner of the bank's organization runs it on their machine:
//   APP_URL=https://workshop.certprep.org npm run github:app
// It opens a local page on 127.0.0.1, GitHub creates the App with the right
// permissions, events and webhook, and the installation step returns here.
// The credentials are written to .workshop/github-app.env (mode 600).
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { bank } from "../lib/bank/config";

const [org] = bank.split("/");
const port = Number(process.env.GITHUB_APP_SETUP_PORT || 3198);
const appUrl = (process.env.APP_URL || "https://workshop.certprep.org").replace(
  /\/$/,
  "",
);
const local = `http://127.0.0.1:${port}`;
const out = ".workshop/github-app.env";
const state = randomBytes(16).toString("hex");
const host = new URL(appUrl).host;
const manifest = {
  name: process.env.GITHUB_APP_NAME || `Question Workshop (${host})`,
  url: appUrl,
  description:
    "Publishes reviewed Question Workshop proposals to the question bank.",
  hook_attributes: { url: appUrl + "/api/github/webhook", active: true },
  redirect_url: local + "/created",
  setup_url: local + "/installed",
  public: false,
  default_permissions: {
    contents: "write",
    pull_requests: "write",
    checks: "read",
    statuses: "read",
    administration: "read",
    metadata: "read",
  },
  default_events: ["push", "pull_request", "check_suite"],
};
const html = (body: string) =>
  `<!doctype html><meta charset="utf-8"><title>Question Workshop GitHub App</title><body style="font:16px system-ui;max-width:40rem;margin:3rem auto">${body}</body>`;
const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let creds: Record<string, string> = {};
let slug = "";

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", local);
  try {
    if (url.pathname === "/") {
      res.end(
        html(`<h1>Create the GitHub App</h1>
<p>This creates a private App owned by <b>${escape(org)}</b> that sends webhooks to <code>${escape(manifest.hook_attributes.url)}</code>. You need to be an owner of the organization.</p>
<form method="post" action="https://github.com/organizations/${encodeURIComponent(org)}/settings/apps/new?state=${state}">
<input type="hidden" name="manifest" value="${escape(JSON.stringify(manifest))}">
<button style="font-size:1rem;padding:.5rem 1rem">Continue to GitHub</button></form>`),
      );
    } else if (url.pathname === "/created") {
      if (url.searchParams.get("state") !== state)
        throw Error("State mismatch.");
      const code = url.searchParams.get("code") || "";
      if (!/^[\w-]+$/.test(code)) throw Error("Missing manifest code.");
      const r = await fetch(
        `https://api.github.com/app-manifests/${code}/conversions`,
        {
          method: "POST",
          headers: {
            accept: "application/vnd.github+json",
            "user-agent": "question-workshop-setup",
          },
        },
      );
      if (!r.ok) throw Error(`GitHub returned ${r.status} for the manifest.`);
      const app = await r.json();
      slug = app.slug;
      creds = {
        GITHUB_REPOSITORY: bank,
        GITHUB_APP_ID: String(app.id),
        GITHUB_PRIVATE_KEY: app.pem.trim().replaceAll("\n", "\\n"),
        GITHUB_WEBHOOK_SECRET: app.webhook_secret,
      };
      await save();
      res.writeHead(302, {
        location: `https://github.com/apps/${slug}/installations/new`,
      });
      res.end();
      console.log(`Created GitHub App ${app.html_url}`);
    } else if (url.pathname === "/installed") {
      const id = url.searchParams.get("installation_id") || "";
      if (!/^\d+$/.test(id) || !creds.GITHUB_APP_ID)
        throw Error("Missing installation.");
      creds.GITHUB_INSTALLATION_ID = id;
      await save();
      res.end(
        html(
          `<h1>Done</h1><p>Installation ${id} recorded. Install the App on <b>${escape(bank)}</b> only. You can close this tab.</p>`,
        ),
      );
      console.log(`Recorded installation ${id}. Credentials are in ${out}.`);
      server.close();
    } else {
      res.writeHead(404).end();
    }
  } catch (e) {
    res.writeHead(400).end(html(escape((e as Error).message)));
  }
});

async function save() {
  await mkdir(".workshop", { recursive: true });
  await writeFile(
    out,
    Object.entries(creds)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") + "\n",
    { mode: 0o600 },
  );
}

server.listen(port, "127.0.0.1", () =>
  console.log(`Open ${local} to create the GitHub App for ${bank}.`),
);
