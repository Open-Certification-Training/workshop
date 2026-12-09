import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root =
  process.env.WORKSHOP_TEST_DIR || mkdtempSync(join(tmpdir(), "qw-"));
process.env.WORKSHOP_TEST_DIR = root;
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 90000,
  use: {
    actionTimeout: 15000,
    baseURL: "http://localhost:3117",
    channel: process.env.CHROME_CHANNEL || "chrome",
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: "node --import tsx scripts/dev.ts",
    url: "http://localhost:3117",
    timeout: 120000,
    reuseExistingServer: false,
    env: {
      PORT: "3117",
      WORKSHOP_HOST: "localhost",
      WORKSHOP_DB_PORT: "55437",
      WORKSHOP_DATA_DIR: root,
      NEXT_DIST_DIR: ".next-e2e",
      GOOGLE_CLIENT_ID: "workshop-test.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "local-test-only",
    },
  },
});
