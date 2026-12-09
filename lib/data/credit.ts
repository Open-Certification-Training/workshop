// GitHub commit credit: linked GitHub profiles and the OAuth link handshake.
import { pool, row, rows, type Queryable } from "../db";
import type { CreditProfileRow } from "./types";

export async function getCreditProfile(uid: string, cx?: Queryable) {
  return row<CreditProfileRow>(
    "select * from credit_profiles where uid=$1",
    [uid],
    cx,
  );
}

/** Links a GitHub account; relinking clears the chosen address. */
export async function saveCreditProfile(
  uid: string,
  login: string,
  emails: string[],
) {
  await pool.query(
    "insert into credit_profiles(uid,login,emails) values($1,$2,$3) on conflict(uid) do update set login=excluded.login,emails=excluded.emails,selected=null",
    [uid, login, emails],
  );
}

export async function selectCreditEmail(uid: string, email: string | null) {
  await pool.query("update credit_profiles set selected=$2 where uid=$1", [
    uid,
    email,
  ]);
}

/** Stores a GitHub OAuth state token, valid for ten minutes. */
export async function createOAuthState(token: string, uid: string) {
  await pool.query(
    "insert into oauth_states values($1,$2,now()+interval '10 minutes')",
    [token, uid],
  );
}

/** Deletes an unexpired state token; true if it belonged to the user. */
export async function consumeOAuthState(token: string | null, uid: string) {
  return (
    (
      await rows(
        "delete from oauth_states where token=$1 and uid=$2 and expires>now() returning uid",
        [token, uid],
      )
    ).length > 0
  );
}
