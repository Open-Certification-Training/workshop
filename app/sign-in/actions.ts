"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, googleSignInEnabled, localDemo } from "@/lib/auth";
import { checkNameAndEmail } from "@/lib/validate";
import { safeReturn } from "@/lib/questions";
import { certificationsPage, signed, str } from "@/lib/actions";
export async function signInWithGoogle(f: FormData) {
  return startGoogle(f, false);
}
export async function linkGoogle(f: FormData) {
  await signed();
  return startGoogle(f, true);
}
async function startGoogle(f: FormData, linking: boolean) {
  const back = safeReturn(str(f, "next"));
  const errorPage =
    (linking ? "/settings?" : "/sign-in?") +
    new URLSearchParams({ next: back, method: "google" });
  let url: string | undefined;
  if (googleSignInEnabled) {
    try {
      const options = {
        headers: await headers(),
        body: {
          provider: "google" as const,
          callbackURL: linking ? "/settings" : back,
          // A first Google sign-in creates the account; it then adds a certification.
          ...(linking ? {} : { newUserCallbackURL: certificationsPage(back) }),
          errorCallbackURL: errorPage,
          disableRedirect: true,
        },
      };
      const api = getAuth().api;
      const result = linking
        ? await api.linkSocialAccount(options)
        : await api.signInSocial(options);
      url = result.url;
    } catch {
      // Return to the sign-in form if the provider cannot be started.
    }
  }
  redirect(url || errorPage + "&error=unavailable");
}
export async function signin(_: string, f: FormData) {
  const email = str(f, "email"),
    name = str(f, "name") || "Contributor",
    back = safeReturn(str(f, "next"));
  const invalid = checkNameAndEmail(name, email);
  if (invalid) return invalid;
  try {
    await getAuth().api.signInMagicLink({
      headers: await headers(),
      body: { email, name, callbackURL: back },
    });
  } catch {
    return "The sign-in email could not be sent. Please try again.";
  }
  return localDemo
    ? "Your sign-in link was written to the local server terminal."
    : "Check your email for your sign-in link.";
}
export async function signout() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/sign-in");
}
