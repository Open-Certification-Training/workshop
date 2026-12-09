"use server";
import { revalidatePath } from "next/cache";
import { signed, str } from "@/lib/actions";
import { fetchCredlyBadge } from "@/lib/badges";
import {
  autoVerified,
  CertificationStatus,
  checkBadgeLink,
  checkCertificationName,
  checkPdf,
  MAX_PDF_BYTES,
  safeFileName,
} from "@/lib/certifications";
import {
  decideCertification,
  deleteCertification,
  insertCertification,
  listCertifications,
} from "@/lib/data/certifications";

/** Most proofs one account can hold, so uploads cannot fill the database. */
const MAX_PROOFS = 10;

export async function addCertification(_: string, f: FormData) {
  const u = await signed();
  const name = str(f, "name"),
    kind = str(f, "kind");
  const invalidName = checkCertificationName(name);
  if (invalidName) return invalidName;
  if ((await listCertifications(u.id)).length >= MAX_PROOFS)
    return `You can add up to ${MAX_PROOFS} certifications. Remove one first.`;
  if (kind === "pdf") {
    const file = f.get("file");
    if (!(file instanceof File) || file.size === 0)
      return "Choose a PDF certificate to upload.";
    if (file.size > MAX_PDF_BYTES) return "The PDF must be 5 MB or smaller.";
    const bytes = Buffer.from(await file.arrayBuffer());
    const invalid = checkPdf(file.name, bytes.length, bytes);
    if (invalid) return invalid;
    await insertCertification({
      userId: u.id,
      name,
      kind: "pdf",
      file: bytes,
      fileName: safeFileName(file.name),
      status: CertificationStatus.Pending,
    });
  } else if (kind === "link") {
    const link = checkBadgeLink(str(f, "url"));
    if (!link.ok) return link.error;
    const badge = link.credlyId
      ? await fetchCredlyBadge(link.credlyId, u.email)
      : null;
    if (link.credlyId && !badge)
      return "Credly could not find that badge. Check that the link is correct and the badge is public.";
    if (badge?.revoked) return "Credly reports that this badge was revoked.";
    const verified = autoVerified(badge);
    await insertCertification({
      userId: u.id,
      name,
      kind: "link",
      url: link.url,
      badge,
      status: verified
        ? CertificationStatus.Verified
        : CertificationStatus.Pending,
      verifiedBy: verified ? "credly" : undefined,
    });
  } else return "Choose a PDF certificate or a badge link.";
  revalidatePath("/certifications");
  return "";
}

export async function removeCertification(f: FormData) {
  const u = await signed();
  await deleteCertification(str(f, "id"), u.id);
  revalidatePath("/certifications");
}

export async function reviewCertification(f: FormData) {
  const u = await signed();
  if (!u.maintainer) throw Error("Maintainer access required.");
  const decision = str(f, "decision"),
    note = str(f, "note").slice(0, 500);
  if (
    decision !== CertificationStatus.Verified &&
    decision !== CertificationStatus.Rejected
  )
    throw Error("Choose verify or reject.");
  await decideCertification(str(f, "id"), decision, u.id, note);
  revalidatePath("/certifications/review");
}
