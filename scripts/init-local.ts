import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { git } from "../lib/bank/git";
import { offline } from "../lib/bank/config";
import { pool } from "../lib/db";
import { migrateBank } from "../lib/bank/ids";
import { indexBank } from "../lib/bank/indexer";
import { migrate } from "./migrate";

const origin = process.env.LOCAL_BANK;
if (!offline || !origin || !process.env.DATABASE_URL) {
  throw new Error(
    "Local initialization requires WORKSHOP_LOCAL, LOCAL_BANK, and DATABASE_URL.",
  );
}
const state = dirname(origin);
await mkdir(state, { recursive: true });

// Containers share this generated secret across restarts. The native launcher supplies its own.
if (!process.env.BETTER_AUTH_SECRET) {
  const envFile = join(state, "auth.env");
  if (!existsSync(envFile)) {
    await writeFile(
      envFile,
      `BETTER_AUTH_SECRET=${randomBytes(40).toString("hex")}\n`,
      {
        mode: 0o600,
        flag: "wx",
      },
    );
  }
  process.loadEnvFile(envFile);
}

try {
  if (!existsSync(origin)) {
    const staging = await mkdtemp(join(state, "seed-"));
    try {
      const seed = join(staging, "checkout");
      const hasPilot = existsSync("data/pilot");
      await mkdir(seed);
      if (hasPilot) await cp("data/pilot", seed, { recursive: true });
      await cp("data/schema.json", join(seed, "schema.json"));
      await git(seed, "init", "-b", "main");
      await git(seed, "add", ".");
      await git(seed, "commit", "-m", "Initialize local question bank");
      if (hasPilot) {
        await migrateBank(seed);
        await git(seed, "add", ".");
        await git(
          seed,
          "commit",
          "-m",
          "Give every pilot question a permanent ID",
        );
      }
      const bare = join(staging, "origin.git");
      await git(staging, "clone", "--bare", "--no-local", seed, bare);
      await rename(bare, origin);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }
  await migrate();
  await indexBank();
  console.log("Local database and question bank are ready.");
} finally {
  await pool.end();
}
