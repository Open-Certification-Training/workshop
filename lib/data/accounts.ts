// Read-only lookups in the Better Auth tables.
import { rows } from "../db";

export async function hasLinkedProvider(userId: string, providerId: string) {
  return (
    (
      await rows(
        'select 1 from account where "userId"=$1 and "providerId"=$2 limit 1',
        [userId, providerId],
      )
    ).length > 0
  );
}

export async function countPasskeys(userId: string) {
  return (
    await rows<{ n: number }>(
      'select count(*)::int as n from passkey where "userId"=$1',
      [userId],
    )
  )[0].n;
}
