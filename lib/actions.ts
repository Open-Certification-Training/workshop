import { redirect } from "next/navigation";
import { member } from "@/lib/session";
export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export async function signed() {
  const u = await member();
  if (!u) redirect("/sign-in");
  return u;
}
/** Where an account without a certification proof adds one. */
export function certificationsPage(next: string) {
  return "/certifications?step=sign-up&next=" + encodeURIComponent(next);
}
/**
 * A signed-in account that may contribute: proposing, editing and commenting
 * require a certification proof that was not rejected.
 */
export async function contributor(next = "/") {
  const u = await signed();
  if (!u.certified) redirect(certificationsPage(next));
  return u;
}
