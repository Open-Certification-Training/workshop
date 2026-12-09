"use server";
import { member } from "@/lib/session";
import { recordPilotStage } from "@/lib/data/activity";
export async function editorOpened() {
  const u = await member();
  if (u) await recordPilotStage(u.id, "Opened editor");
}
