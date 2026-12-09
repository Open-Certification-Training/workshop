import EmbeddedPostgres from "embedded-postgres";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
const root = resolve(process.env.WORKSHOP_DATA_DIR || ".workshop"),
  port = Number(process.env.PORT || 3100),
  dbPort = Number(process.env.WORKSHOP_DB_PORT || 55433),
  // Passkeys need a domain origin; set WORKSHOP_HOST=localhost to try them.
  host = process.env.WORKSHOP_HOST || "127.0.0.1";
const children = new Set<ChildProcess>();
const pg = new EmbeddedPostgres({
  databaseDir: root + "/postgres",
  user: "workshop",
  password: "local-workshop",
  port: dbPort,
  persistent: true,
  postgresFlags: [
    "-c",
    "listen_addresses=127.0.0.1",
    "-c",
    "unix_socket_directories=" + root,
  ],
  onLog: () => {},
  onError: () => {},
});
let started = false,
  ending = false;
async function stop(code: number) {
  if (ending) return;
  ending = true;
  for (const child of children) child.kill("SIGTERM");
  if (started) await pg.stop();
  process.exit(code);
}
for (const s of ["SIGINT", "SIGTERM"] as const)
  process.on(s, () => void stop(0));
await mkdir(root, { recursive: true });
if (!existsSync(root + "/secret"))
  await writeFile(root + "/secret", randomBytes(40).toString("hex"), {
    mode: 0o600,
  });
Object.assign(process.env, {
  WORKSHOP_LOCAL: "1",
  APP_URL: `http://${host}:${port}`,
  BETTER_AUTH_SECRET: (await readFile(root + "/secret", "utf8")).trim(),
  DATABASE_URL: `postgres://workshop:local-workshop@127.0.0.1:${dbPort}/postgres`,
  LOCAL_BANK: root + "/origin.git",
  BANK_CACHE: root + "/worker-bank",
  MAINTAINER_EMAILS: "maintainer@example.test",
});
function child(bin: string, args: string[]) {
  const p = spawn(bin, args, { stdio: "inherit", env: process.env });
  children.add(p);
  p.on("exit", () => children.delete(p));
  return p;
}
function step(bin: string, args: string[]) {
  return new Promise<void>((ok, no) =>
    child(bin, args).once("exit", (code) =>
      code === 0 ? ok() : no(Error(bin + " exited " + code)),
    ),
  );
}
try {
  if (!existsSync(root + "/postgres/PG_VERSION")) await pg.initialise();
  await pg.start();
  started = true;
  await step("node", ["--import", "tsx", "scripts/init-local.ts"]);
  console.log(
    "Question Workshop at " +
      process.env.APP_URL +
      " · local maintainer: maintainer@example.test",
  );
  const worker = child("node", ["--import", "tsx", "worker/index.ts"]);
  const web = child("node", [
    "node_modules/next/dist/bin/next",
    "dev",
    "--hostname",
    host,
    "--port",
    String(port),
  ]);
  worker.on("exit", (c) => void stop(c ?? 1));
  web.on("exit", (c) => void stop(c ?? 1));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  await stop(1);
}
