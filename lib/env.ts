// Settings, read from the environment in one place. Each value is read and
// validated the first time it is used and then kept, so `next build` works
// without production secrets, and a script that loads an env file before
// first use (scripts/init-local.ts) still sees the loaded values.

type Source = Record<string, string | undefined>;

const DEFAULT_REPOSITORY = "Open-Certification-Training/network-plus";
const DEFAULT_BANK_CACHE = ".workshop/worker-bank";
const DEFAULT_EXAMS = "N10-009";
const DEFAULT_REQUIRED_CHECKS = "Quality gate";

/** A comma-separated setting as a list of trimmed, non-empty entries. */
export function parseList(value: string | undefined) {
  return (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The public origin without a trailing slash, or undefined when unset. */
export function normalizeAppUrl(value: string | undefined) {
  const url = value?.trim().replace(/\/+$/, "");
  if (!url) return undefined;
  try {
    new URL(url);
  } catch {
    throw Error(
      "APP_URL must be an absolute URL, such as https://example.org.",
    );
  }
  return url;
}

/** Maintainer addresses, lowercased for comparison. */
export function parseMaintainerEmails(value: string | undefined) {
  return parseList(value).map((s) => s.toLowerCase());
}

/** Top-level exam folders of the bank. Each one is a single path segment. */
export function parseBankExams(value: string | undefined) {
  const exams = parseList(value);
  if (!exams.length) return [DEFAULT_EXAMS];
  for (const exam of exams)
    if (!/^[\w.-]+$/.test(exam) || exam === "." || exam === "..")
      throw Error(`BANK_EXAMS contains an invalid exam folder: ${exam}`);
  return exams;
}

function trimmed(value: string | undefined) {
  return value?.trim() || undefined;
}

/** Builds the settings object over `source`. Each getter is evaluated once. */
export function readEnv(source: Source = process.env) {
  const cache = new Map<string, unknown>();
  function once<T>(key: string, read: () => T): T {
    if (!cache.has(key)) cache.set(key, read());
    return cache.get(key) as T;
  }
  const settings = {
    /** Public origin, without a trailing slash. */
    get appUrl() {
      return once("appUrl", () => normalizeAppUrl(source.APP_URL));
    },
    get databaseUrl() {
      return source.DATABASE_URL;
    },
    get betterAuthSecret() {
      return source.BETTER_AUTH_SECRET;
    },
    get smtpUrl() {
      return source.SMTP_URL || undefined;
    },
    get mailFrom() {
      return source.MAIL_FROM;
    },
    get maintainerEmails() {
      return once("maintainerEmails", () =>
        parseMaintainerEmails(source.MAINTAINER_EMAILS),
      );
    },
    /** Google sign-in, when both the client ID and secret are set. */
    get google() {
      return once("google", () => {
        const clientId = trimmed(source.GOOGLE_CLIENT_ID),
          clientSecret = trimmed(source.GOOGLE_CLIENT_SECRET);
        return clientId && clientSecret
          ? { clientId, clientSecret }
          : undefined;
      });
    },
    /** The GitHub App the worker publishes with, when its key is set. */
    get githubApp() {
      return once("githubApp", () => {
        const privateKey = source.GITHUB_PRIVATE_KEY?.replaceAll("\\n", "\n");
        return privateKey
          ? {
              appId: source.GITHUB_APP_ID!,
              privateKey,
              installationId: Number(source.GITHUB_INSTALLATION_ID),
            }
          : undefined;
      });
    },
    get githubWebhookSecret() {
      return source.GITHUB_WEBHOOK_SECRET || undefined;
    },
    /** OAuth app for contributor-selected co-author credit. */
    get githubOAuth() {
      return {
        clientId: source.GITHUB_OAUTH_CLIENT_ID || undefined,
        clientSecret: source.GITHUB_OAUTH_CLIENT_SECRET || undefined,
      };
    },
    /** The bank repository, "owner/name". */
    get githubRepository() {
      return source.GITHUB_REPOSITORY || DEFAULT_REPOSITORY;
    },
    /** The worker's writable Git checkout (relative paths resolve from the cwd). */
    get bankCache() {
      return source.BANK_CACHE || DEFAULT_BANK_CACHE;
    },
    /** The local pilot's bank repository path. */
    get localBank() {
      return source.LOCAL_BANK || undefined;
    },
    /** Top-level exam folders the workshop indexes and publishes to. */
    get bankExams() {
      return once("bankExams", () => parseBankExams(source.BANK_EXAMS));
    },
    /** Checks required before merging when the bank has no strict branch rule. */
    get requiredChecks() {
      return once("requiredChecks", () =>
        parseList(source.REQUIRED_CHECKS || DEFAULT_REQUIRED_CHECKS),
      );
    },
    /** The local pilot outside production: demo sign-in and terminal mail. */
    get localDemo() {
      return source.WORKSHOP_LOCAL === "1" && source.NODE_ENV !== "production";
    },
    /** The local pilot publishing to a local Git bank instead of GitHub. */
    get offline() {
      return Boolean(source.LOCAL_BANK) && settings.localDemo;
    },
  };
  return settings;
}

export type Env = ReturnType<typeof readEnv>;
export const env: Env = readEnv();
