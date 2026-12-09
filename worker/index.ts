import { run } from "graphile-worker";
import { pool, enqueue } from "../lib/db";
import { clearSyncError, setSyncError } from "../lib/data/proposals";
import { reconcile, synchronizeProposal } from "../lib/bank/publish";
import { notificationMessages } from "../lib/data/notifications";
import { deliver, type Mail } from "../lib/mail";
import type { NotificationEvent } from "../lib/notifications";
await enqueue(pool, "reconcile", {});
const runner = await run({
  pgPool: pool,
  concurrency: 1,
  crontab: "*/5 * * * * reconcile",
  taskList: {
    reconcile: async () => {
      await reconcile();
    },
    proposal: async (payload) => {
      const { id } = payload as { id: string };
      try {
        await synchronizeProposal(id);
        await clearSyncError(id);
      } catch (e) {
        await setSyncError(id, (e as Error).message.slice(0, 400));
        throw e;
      }
    },
    // An event fans out to one `email` job per recipient, so a failed
    // delivery retries only that message.
    notify: async (payload, helpers) => {
      for (const mail of await notificationMessages(
        payload as NotificationEvent,
      ))
        await helpers.addJob("email", mail, { maxAttempts: 8 });
    },
    email: async (payload) => {
      await deliver(payload as Mail);
    },
  },
});
await runner.promise;
