import { redirect } from "next/navigation";
import { member } from "@/lib/session";
import { googleSignInEnabled, localDemo, signInErrorMessage } from "@/lib/auth";
import { signInWithGoogle } from "./actions";
import { safeReturn } from "@/lib/questions";
import { Crumb } from "../components/ui";
import SignInForm from "./form";
import PasskeySignIn from "./passkey";
import Link from "next/link";
export const metadata = { title: "Sign in" };
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; method?: string; error?: string }>;
}) {
  const params = await searchParams;
  const back = safeReturn(params.next);
  if (await member()) redirect(back);
  return (
    <div className="narrow">
      <Crumb>Sign in</Crumb>
      <h1>Sign in</h1>
      <p className="summary mb-3">
        Sign in to save drafts, comment, and submit proposals. Your email stays
        private.
      </p>
      <section className="surface">
        {params.error && (
          <p role="alert" className="alert alert-warning">
            {signInErrorMessage(params.error, params.method)}
          </p>
        )}
        <PasskeySignIn back={back} />
        <hr />
        {googleSignInEnabled && (
          <>
            <form action={signInWithGoogle}>
              <input type="hidden" name="next" value={back} />
              <button className="border-0 bg-transparent p-0 rounded-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size Google brand button */}
                <img
                  src="/sign-in-with-google.png"
                  width="180"
                  height="40"
                  alt="Sign in with Google"
                />
              </button>
            </form>
            <p className="small-note mt-2">
              New accounts use your Google profile name as a public display
              name. You can change it in account settings.
            </p>
            <hr />
            <h2>Sign in by email</h2>
          </>
        )}
        <SignInForm back={back} />
        <p className="small-note mt-3 mb-0">
          New to Question Workshop?{" "}
          <Link href={"/sign-up?next=" + encodeURIComponent(back)}>
            Sign up
          </Link>
        </p>
      </section>
      {localDemo && (
        <section className="section-block">
          <h2>Local preview</h2>
          <p>Try the workflow with a local account.</p>
          <form method="post" action="/api/local-sign-in" className="actions">
            <input type="hidden" name="next" value={back} />
            <button name="role" value="contributor" className="btn btn-light">
              Try contributor
            </button>
            <button name="role" value="maintainer" className="btn btn-light">
              Try maintainer
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
