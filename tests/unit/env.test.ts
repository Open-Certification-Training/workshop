import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAppUrl,
  parseBankExams,
  parseMaintainerEmails,
  readEnv,
} from "../../lib/env";

test("APP_URL is trimmed and loses trailing slashes", () => {
  assert.equal(
    normalizeAppUrl("https://workshop.example.org/"),
    "https://workshop.example.org",
  );
  assert.equal(
    normalizeAppUrl(" http://127.0.0.1:3100// "),
    "http://127.0.0.1:3100",
  );
  assert.equal(normalizeAppUrl(undefined), undefined);
  assert.equal(normalizeAppUrl(""), undefined);
  assert.throws(() => normalizeAppUrl("workshop.example.org"), /APP_URL/);
  assert.equal(
    readEnv({ APP_URL: "https://a.example/" }).appUrl,
    "https://a.example",
  );
});

test("MAINTAINER_EMAILS is a lowercased, trimmed list", () => {
  assert.deepEqual(
    parseMaintainerEmails(" Ada@Example.org, ,bob@example.org "),
    ["ada@example.org", "bob@example.org"],
  );
  assert.deepEqual(parseMaintainerEmails(undefined), []);
});

test("BANK_EXAMS defaults to N10-009 and accepts only folder names", () => {
  assert.deepEqual(parseBankExams(undefined), ["N10-009"]);
  assert.deepEqual(parseBankExams(" , "), ["N10-009"]);
  assert.deepEqual(parseBankExams("N10-009, 220-1101"), [
    "N10-009",
    "220-1101",
  ]);
  assert.throws(() => parseBankExams("N10-009,../etc"), /BANK_EXAMS/);
  assert.throws(() => parseBankExams(".."), /BANK_EXAMS/);
  assert.deepEqual(readEnv({}).bankExams, ["N10-009"]);
});

test("derived settings keep their previous defaults", () => {
  const e = readEnv({});
  assert.equal(e.githubRepository, "Open-Certification-Training/network-plus");
  assert.equal(e.bankCache, ".workshop/worker-bank");
  assert.deepEqual(e.requiredChecks, ["Quality gate"]);
  assert.equal(e.localDemo, false);
  assert.equal(e.offline, false);
  assert.equal(e.google, undefined);
  assert.equal(e.githubApp, undefined);
  const local = readEnv({ WORKSHOP_LOCAL: "1", LOCAL_BANK: "/tmp/bank.git" });
  assert.equal(local.localDemo, true);
  assert.equal(local.offline, true);
  assert.equal(
    readEnv({ WORKSHOP_LOCAL: "1", LOCAL_BANK: "x", NODE_ENV: "production" })
      .offline,
    false,
  );
  assert.deepEqual(
    readEnv({ GOOGLE_CLIENT_ID: " id ", GOOGLE_CLIENT_SECRET: "secret" })
      .google,
    { clientId: "id", clientSecret: "secret" },
  );
  assert.equal(
    readEnv({ GITHUB_PRIVATE_KEY: "a\\nb" }).githubApp?.privateKey,
    "a\nb",
  );
});

test("settings are read when first used, not when created", () => {
  const source: Record<string, string | undefined> = {};
  const e = readEnv(source);
  source.BETTER_AUTH_SECRET = "loaded-later";
  assert.equal(e.betterAuthSecret, "loaded-later");
});
