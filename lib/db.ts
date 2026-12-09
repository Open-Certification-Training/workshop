import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { env } from "./env";
const globalDb = globalThis as typeof globalThis & { workshopPool?: Pool };
export const pool = (globalDb.workshopPool ??= new Pool({
  connectionString: env.databaseUrl,
  max: 8,
}));
/** Runs queries: the pool, or the client of a `transaction()`. */
export type Queryable = Pool | PoolClient;
/** Runs a parameterized query. Pass the row type; untyped rows have unknown fields. */
export async function rows<T extends QueryResultRow = Record<string, unknown>>(
  statement: string,
  args: unknown[] = [],
  cx: Queryable = pool,
) {
  return (await cx.query<T>(statement, args)).rows;
}
export async function transaction<T>(fn: (cx: PoolClient) => Promise<T>) {
  const cx = await pool.connect();
  try {
    await cx.query("begin");
    const result = await fn(cx);
    await cx.query("commit");
    return result;
  } catch (e) {
    await cx.query("rollback");
    throw e;
  } finally {
    cx.release();
  }
}
export async function enqueue(
  cx: Queryable,
  task: string,
  payload: { id?: string },
) {
  // One pending job per task and proposal. A burst of webhooks for the same
  // pull request collapses into a single run, and re-enqueueing a failed job
  // retries it now instead of after its backoff. If the job is running, the
  // worker queues one follow-up run behind it.
  await cx.query(
    "select graphile_worker.add_job($1,$2::json,queue_name=>'bank',job_key=>$3,job_key_mode=>'replace')",
    [task, JSON.stringify(payload), task + ":" + (payload.id ?? "all")],
  );
}
/** The first row of a query, or undefined when it returns none. */
export async function row<T extends QueryResultRow = Record<string, unknown>>(
  statement: string,
  args: unknown[] = [],
  cx: Queryable = pool,
): Promise<T | undefined> {
  return (await rows<T>(statement, args, cx))[0];
}
