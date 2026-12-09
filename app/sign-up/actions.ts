"use server";
import { headers } from "next/headers";
import { getAuth, localDemo } from "@/lib/auth";
import { checkNameAndEmail } from "@/lib/validate";
import { safeReturn } from "@/lib/questions";
import { str } from "@/lib/actions";
export async function signup(_: string, f: FormData) {
  const email = str(f, "email"),
    name = str(f, "name"),
    back = safeReturn(str(f, "next"));
  const invalid = checkNameAndEmail(name, email);
  if (invalid) return invalid;
  try {
    // The link confirms the address and signs in; the passkey step follows.
    await getAuth().api.signInMagicLink({
      headers: await headers(),
      body: {
        email,
        name,
        callbackURL: "/sign-up?step=passkey&next=" + encodeURIComponent(back),
      },
    });
  } catch {
    return "The confirmation email could not be sent. Please try again.";
  }
  return localDemo
    ? "Your confirmation link was written to the local server terminal."
    : "Check your email and open the confirmation link to continue.";
}
