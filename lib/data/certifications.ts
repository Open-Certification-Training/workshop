// Certification proofs submitted by contributors. PDF bytes are only read by
// `getCertificationFile`, which the download route guards.
import { randomUUID } from "node:crypto";
import { pool, row, rows } from "../db";
import { CertificationStatus, type BadgeDetails } from "../certifications";

export type CertificationRow = {
  id: string;
  user_id: string;
  name: string;
  kind: "pdf" | "link";
  url: string | null;
  file_name: string | null;
  file_size: number | null;
  badge: BadgeDetails | null;
  status: CertificationStatus;
  verified_by: string | null;
  review_note: string | null;
  created: Date;
  reviewed: Date | null;
};

const columns =
  "id,user_id,name,kind,url,file_name,file_size,badge,status,verified_by,review_note,created,reviewed";

export async function listCertifications(userId: string) {
  return rows<CertificationRow>(
    `select ${columns} from certifications where user_id=$1 order by created`,
    [userId],
  );
}

/** An account can contribute once it has a proof that was not rejected. */
export async function hasCertification(userId: string) {
  const r = await row<{ ok: boolean }>(
    "select exists(select 1 from certifications where user_id=$1 and status<>$2) as ok",
    [userId, CertificationStatus.Rejected],
  );
  return Boolean(r?.ok);
}

export async function insertCertification(c: {
  userId: string;
  name: string;
  kind: "pdf" | "link";
  url?: string;
  file?: Buffer;
  fileName?: string;
  badge?: BadgeDetails | null;
  status: CertificationStatus;
  verifiedBy?: string;
}) {
  const id = randomUUID();
  await pool.query(
    `insert into certifications(id,user_id,name,kind,url,file,file_name,file_size,badge,status,verified_by,reviewed)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,case when $10='Pending' then null else now() end)`,
    [
      id,
      c.userId,
      c.name,
      c.kind,
      c.url ?? null,
      c.file ?? null,
      c.fileName ?? null,
      c.file?.length ?? null,
      c.badge ?? null,
      c.status,
      c.verifiedBy ?? null,
    ],
  );
  return id;
}

/** The owner may remove their own proof. */
export async function deleteCertification(id: string, userId: string) {
  const r = await pool.query(
    "delete from certifications where id=$1 and user_id=$2",
    [id, userId],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function getCertificationFile(id: string) {
  return row<{
    user_id: string;
    file: Buffer;
    file_name: string;
  }>(
    "select user_id,file,file_name from certifications where id=$1 and kind='pdf'",
    [id],
  );
}

export type PendingCertification = CertificationRow & {
  user_name: string;
  user_email: string;
};

/** Proofs for maintainers to check, oldest first, with the account's details. */
export async function listCertificationsToReview(status: CertificationStatus) {
  return rows<PendingCertification>(
    `select ${columns
      .split(",")
      .map((c) => "c." + c)
      .join(",")},u.name as user_name,u.email as user_email
     from certifications c join "user" u on u.id=c.user_id
     where c.status=$1 order by c.created ${status === CertificationStatus.Pending ? "asc" : "desc"} limit 200`,
    [status],
  );
}

export async function countPendingCertifications() {
  const r = await row<{ n: string }>(
    "select count(*) as n from certifications where status=$1",
    [CertificationStatus.Pending],
  );
  return Number(r?.n ?? 0);
}

export async function decideCertification(
  id: string,
  status: CertificationStatus,
  reviewerId: string,
  note: string,
) {
  const r = await pool.query(
    "update certifications set status=$2,verified_by=$3,review_note=$4,reviewed=now() where id=$1",
    [id, status, reviewerId, note || null],
  );
  return (r.rowCount ?? 0) > 0;
}

/**
 * The local pilot's quick sign-in accounts start with a verified demo
 * certification, so they can contribute straight away.
 */
export async function ensureDemoCertification(userId: string) {
  await pool.query(
    `insert into certifications(id,user_id,name,kind,url,status,verified_by,reviewed)
     select $1,$2,'CompTIA Network+ (local demo)','link','https://www.credly.com/badges/00000000-0000-0000-0000-000000000000','Verified','local-demo',now()
     where not exists(select 1 from certifications where user_id=$2)`,
    [randomUUID(), userId],
  );
}
