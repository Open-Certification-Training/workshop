"use server";
import { redirect } from "next/navigation";
import { setEmailNotifications } from "@/lib/data/notifications";
import { signed } from "@/lib/actions";
export async function saveNotifications(f: FormData) {
  const u = await signed();
  await setEmailNotifications(u.id, f.get("email") === "on");
  redirect("/settings?saved=1");
}
