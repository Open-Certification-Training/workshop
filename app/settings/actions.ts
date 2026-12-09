"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAuth, isMaintainer } from "@/lib/auth";
import { validDisplayName } from "@/lib/validate";
import { getCreditProfile, selectCreditEmail } from "@/lib/data/credit";
import {
  findVerifiedUser,
  grantReviewer,
  revokeReviewer,
} from "@/lib/data/reviewers";
import { signed, str } from "@/lib/actions";
export async function saveProfile(f: FormData) {
  const u = await signed(),
    name = str(f, "name"),
    email = str(f, "credit");
  if (!validDisplayName(name)) redirect("/settings?error=name");
  const profile = await getCreditProfile(u.id);
  if (email && !profile?.emails.includes(email))
    throw Error("Choose an address from your linked account.");
  await getAuth().api.updateUser({ headers: await headers(), body: { name } });
  await selectCreditEmail(u.id, email || null);
  redirect("/settings?saved=1");
}
export async function setReviewerAccess(_: string, f: FormData) {
  const user = await signed();
  if (!user.maintainer) return "Maintainer access is required.";
  const operation = str(f, "operation");
  let message: string;
  if (operation === "grant") {
    const account = await findVerifiedUser(str(f, "email"));
    if (!account)
      return "No verified account has that email. Ask the reviewer to sign in first.";
    if (isMaintainer(account.email))
      return "This maintainer already has review access.";
    await grantReviewer(account.id, user.id);
    message = account.name + " has reviewer access.";
  } else if (operation === "revoke") {
    await revokeReviewer(str(f, "user_id"));
    message = "Reviewer access removed.";
  } else return "Choose a reviewer access change.";
  revalidatePath("/settings");
  revalidatePath("/review-queue");
  return message;
}
