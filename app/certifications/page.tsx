import Link from "next/link";
import { redirect } from "next/navigation";
import { member } from "@/lib/session";
import { safeReturn } from "@/lib/questions";
import { CertificationStatus } from "@/lib/certifications";
import {
  countPendingCertifications,
  listCertifications,
} from "@/lib/data/certifications";
import { Crumb, date } from "../components/ui";
import { CertificationStatusBadge, ProofLink } from "./parts";
import { AddCertification } from "./form";
import { removeCertification } from "./actions";
export const metadata = { title: "Certifications" };

export default async function Certifications({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; step?: string }>;
}) {
  const params = await searchParams;
  const back = safeReturn(params.next);
  const signUp = params.step === "sign-up";
  const u = await member();
  if (!u)
    redirect(
      "/sign-in?next=" +
        encodeURIComponent(
          "/certifications?" +
            new URLSearchParams(params as Record<string, string>),
        ),
    );
  const proofs = await listCertifications(u.id);
  const usable = proofs.some((c) => c.status !== CertificationStatus.Rejected);
  const pending = u.maintainer ? await countPendingCertifications() : 0;
  return (
    <div className="narrow">
      <Crumb>{signUp ? "Sign up" : "Certifications"}</Crumb>
      <h1>{signUp ? "Show your certifications" : "Your certifications"}</h1>
      <p className="summary mb-3">
        Contributors hold at least one IT certification. Add a digital badge
        link or upload your PDF certificate. You can propose questions and join
        discussions as soon as you add one. Maintainers check each proof, and
        verified certifications appear on your account.
      </p>
      {u.maintainer && (
        <p className="alert alert-info">
          {pending === 1
            ? "1 certification is"
            : `${pending} certifications are`}{" "}
          waiting for a maintainer.{" "}
          <Link href="/certifications/review">Review certifications</Link>
        </p>
      )}
      {proofs.length > 0 && (
        <section className="surface mb-3" aria-labelledby="added">
          <h2 id="added" className="h5">
            Added
          </h2>
          <ul className="list-group list-group-flush">
            {proofs.map((c) => (
              <li key={c.id} className="list-group-item px-0">
                <div className="d-flex justify-content-between align-items-start gap-3">
                  <div>
                    <strong>{c.name}</strong>{" "}
                    <CertificationStatusBadge status={c.status} />
                    <div className="small-note">
                      <ProofLink c={c} />
                      {c.badge?.name && (
                        <>
                          {" "}
                          · {c.badge.name}
                          {c.badge.issuer && ` by ${c.badge.issuer}`}
                        </>
                      )}
                      {" · added "}
                      {date(c.created)}
                    </div>
                    {c.status === CertificationStatus.Rejected &&
                      c.review_note && (
                        <p className="small-note text-danger mb-0">
                          {c.review_note}
                        </p>
                      )}
                  </div>
                  <form action={removeCertification}>
                    <input type="hidden" name="id" value={c.id} />
                    <button
                      className="btn btn-sm btn-outline-secondary"
                      aria-label={"Remove " + c.name}
                    >
                      Remove
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="surface" aria-labelledby="add">
        <h2 id="add" className="h5">
          {proofs.length ? "Add another certification" : "Add a certification"}
        </h2>
        <AddCertification />
      </section>
      {signUp && (
        <p className="mt-3">
          {usable ? (
            <Link href={back} className="btn btn-primary">
              Continue
            </Link>
          ) : (
            <span className="muted">
              Add a certification to continue. You can still{" "}
              <Link href="/questions">browse questions</Link> without one.
            </span>
          )}
        </p>
      )}
    </div>
  );
}
