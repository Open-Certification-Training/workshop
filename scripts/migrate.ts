import { pathToFileURL } from "node:url";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { getMigrations } from "better-auth/db/migration";
import { runMigrations } from "graphile-worker";
import { getAuth } from "../lib/auth";
import { pool, rows, transaction } from "../lib/db";

const directory = "data/migrations";
/** Numbered SQL files, e.g. 0002_add_index.sql; applied in name order. */
const pattern = /^(\d{4})_[\w-]+\.sql$/;

/** Applies the workshop's pending SQL migrations, each in its own transaction. */
export async function migrateWorkshop() {
  await pool.query(
    "create table if not exists schema_migrations(version text primary key, applied_at timestamptz not null default now())",
  );
  const files = (await readdir(directory))
    .filter((f) => pattern.test(f))
    .sort();
  const versions = files.map((f) => f.match(pattern)![1]);
  if (new Set(versions).size !== versions.length)
    throw Error("Two migrations in " + directory + " share a number.");
  const applied = new Set(
    (
      await rows<{ version: string }>("select version from schema_migrations")
    ).map((r) => r.version),
  );
  for (const [i, file] of files.entries()) {
    if (applied.has(versions[i])) continue;
    const sql = await readFile(join(directory, file), "utf8");
    await transaction(async (cx) => {
      // Serializes concurrent migration runs; the loser finds the row and skips.
      await cx.query("select pg_advisory_xact_lock(8273602)");
      const done = await rows(
        "select 1 from schema_migrations where version=$1",
        [versions[i]],
        cx,
      );
      if (done.length) return;
      await cx.query(sql);
      await cx.query("insert into schema_migrations(version) values($1)", [
        versions[i],
      ]);
    });
    console.log("Applied migration " + file);
  }
}

export async function migrate() {
  await (await getMigrations(getAuth().options)).runMigrations();
  await migrateWorkshop();
  await runMigrations({ pgPool: pool });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await migrate();
  } finally {
    await pool.end();
  }
}
