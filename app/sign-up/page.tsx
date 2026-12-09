import Link from "next/link";
import { redirect } from "next/navigation";
import { member } from "@/lib/session";
import { countPasskeys } from "@/lib/data/accounts";
import { localDemo } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeReturn } from "@/lib/questions";
import { Crumb } from "../components/ui";
import { certificationsPage } from "@/lib/actions";
import SignUpForm from "./form";
import PasskeyStep from "./passkey-step";
export const metadata = { title: "Sign up" };
export default async function SignUp({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; step?: string }>;
}) {
  const params = await searchParams;
  const back = safeReturn(params.next);
  const u = await member();
  if (u) {
    // New accounts add a certification proof after the passkey step.
    const after = u.certified ? back : certificationsPage(back);
    const n = await countPasskeys(u.id);
    if (n > 0 && params.step !== "passkey") redirect(after);
    return (
      <div className="narrow">
        <Crumb>Sign up</Crumb>
        <h1>Create a passkey</h1>
        <p className="summary mb-3">
          Your email address is confirmed. Add a passkey to sign in with your
          fingerprint, face, screen lock, or security key instead of an email
          link.
        </p>
        <section className="surface">
          <PasskeyStep back={after} existing={n} />
        </section>
      </div>
    );
  }
  return (
    <div className="narrow">
      <Crumb>Sign up</Crumb>
      <h1>Sign up</h1>
      <p className="summary mb-3">
        Create an account to save drafts, comment, and submit proposals. We
        email you a link to confirm your address, then you add a passkey.
      </p>
      <section className="surface">
        <SignUpForm back={back} />
        <p className="small-note mt-3 mb-0">
          Already have an account?{" "}
          <Link href={"/sign-in?next=" + encodeURIComponent(back)}>
            Sign in
          </Link>
        </p>
      </section>
      {localDemo && (
        <p className="small-note mt-3">
          Local preview: passkeys work only when the app is opened at its
          configured address ({env.appUrl}).
        </p>
      )}
    </div>
  );
}
