import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { App } from "octokit";
const exec = promisify(execFile);
import { bank, offline } from "./config";
import { env } from "../env";
export const worktree = resolve(env.bankCache);
const app = env.githubApp;
export const github = app
  ? new App({ appId: app.appId, privateKey: app.privateKey })
  : null;
export const [owner, repo] = bank.split("/");
export async function client() {
  if (!github) throw Error("Configure the GitHub App installation.");
  return github.getInstallationOctokit(app!.installationId);
}
export async function git(cwd: string, ...args: string[]) {
  // Git runs with the worker's own environment (PATH, HOME, proxies), so this
  // is the one place that passes process.env on rather than reading settings.
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_AUTHOR_NAME: "Question Workshop",
    GIT_COMMITTER_NAME: "Question Workshop",
    GIT_AUTHOR_EMAIL: "workshop@users.noreply.github.com",
    GIT_COMMITTER_EMAIL: "workshop@users.noreply.github.com",
  };
  if (
    !offline &&
    github &&
    ["fetch", "push", "clone", "ls-remote"].includes(args[0])
  ) {
    const { token } = (await (
      await client()
    ).auth({ type: "installation" })) as { token: string };
    childEnv.GIT_CONFIG_COUNT = "1";
    childEnv.GIT_CONFIG_KEY_0 = "http.https://github.com/.extraheader";
    childEnv.GIT_CONFIG_VALUE_0 =
      "Authorization: Basic " +
      Buffer.from("x-access-token:" + token).toString("base64");
  }
  try {
    return (
      await exec("git", ["-C", cwd, ...args], {
        env: childEnv,
        maxBuffer: 32 * 1024 * 1024,
      })
    ).stdout.trimEnd();
  } catch (e) {
    const err = e as { stderr?: string };
    throw Error(
      (err.stderr || "Git operation failed.")
        .replace(/https:\/\/[^ @]+@/g, "https://")
        .slice(0, 450),
    );
  }
}
