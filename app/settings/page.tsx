import Link from "next/link";
import { redirect } from "next/navigation";
import { member } from "@/lib/session";
import { getCreditProfile } from "@/lib/data/credit";
import { listReviewers } from "@/lib/data/reviewers";
import { hasLinkedProvider } from "@/lib/data/accounts";
import { Crumb } from "../components/ui";
import { linkGoogle, signout } from "../sign-in/actions";
import { saveProfile } from "./actions";
import { googleSignInEnabled, signInErrorMessage } from "@/lib/auth";
import { env } from "@/lib/env";
import { ReviewerAccess } from "./reviewers";
import { EmailNotifications } from "./notifications";
import { emailNotificationsEnabled } from "@/lib/data/notifications";
export const metadata = { title: "Account settings" };
export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; method?: string }>;
}) {
  const u = await member();
  if (!u) redirect("/sign-in?next=/settings");
  const c = await getCreditProfile(u.id);
  const reviewers = u.maintainer ? await listReviewers() : [];
  const params = await searchParams;
  const emailEnabled = await emailNotificationsEnabled(u.id);
  const linkedGoogle =
    googleSignInEnabled && (await hasLinkedProvider(u.id, "google"));
  return (
    <div className="narrow">
      <Crumb>Account</Crumb>
      <div className="hero">
        <h1>Account settings</h1>
        <form action={signout}>
          <button className="btn btn-light">Sign out</button>
        </form>
      </div>
      {params.saved && (
        <p role="status" className="alert alert-success">
          Settings saved.
        </p>
      )}
      {params.error && (
        <p role="alert" className="alert alert-warning">
          {params.method === "google"
            ? signInErrorMessage(params.error, "link-google")
            : "Enter a public name of 2–60 characters without an email address."}
        </p>
      )}
      <form action={saveProfile} className="surface form-stack">
        <div>
          <label className="form-label" htmlFor="name">
            Public display name
          </label>
          <input
            className="form-control"
            id="name"
            name="name"
            required
            defaultValue={u.name}
          />
        </div>
        <p className="muted">
          Signed in as {u.email} ·{" "}
          {u.maintainer
            ? "Maintainer"
            : u.reviewer
              ? "Verified reviewer"
              : "Contributor"}
        </p>
        <h2>GitHub commit credit</h2>
        {c ? (
          <>
            <label className="form-label" htmlFor="credit">
              Public commit attribution
            </label>
            <select
              id="credit"
              name="credit"
              className="form-select"
              defaultValue={c.selected || ""}
            >
              <option value="">No public commit credit</option>
              {c.emails.map((e) => (
                <option value={e} key={e}>
                  {c.login} &lt;{e}&gt;
                </option>
              ))}
            </select>
            <p className="small-note">
              The selected name and address will appear in public Git history
              for new submissions. Pending proposals have their own attribution
              setting.
            </p>
          </>
        ) : env.githubOAuth.clientId ? (
          <a href="/api/github/connect" className="btn btn-light">
            Connect GitHub for optional credit
          </a>
        ) : (
          <p className="muted">
            GitHub account linking is unavailable in this environment. You can
            still submit changes under your display name.
          </p>
        )}
        <button className="btn btn-primary">Save settings</button>
      </form>
      <section className="section-block">
        <h2>Certifications</h2>
        <p>
          Your certification proofs and their status.{" "}
          <Link href="/certifications">Manage certifications</Link>
          {u.maintainer && (
            <>
              {" · "}
              <Link href="/certifications/review">Review certifications</Link>
            </>
          )}
        </p>
      </section>
      <EmailNotifications enabled={emailEnabled} />
      {googleSignInEnabled && (
        <section className="section-block">
          <h2>Google sign-in</h2>
          {linkedGoogle ? (
            <p>Google is connected to this account.</p>
          ) : (
            <form action={linkGoogle}>
              <button className="btn btn-outline-secondary">
                Connect Google
              </button>
            </form>
          )}
        </section>
      )}
      {u.maintainer && <ReviewerAccess reviewers={reviewers} />}
    </div>
  );
}
