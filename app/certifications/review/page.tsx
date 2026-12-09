import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { member } from "@/lib/session";
import { CertificationStatus } from "@/lib/certifications";
import { listCertificationsToReview } from "@/lib/data/certifications";
import { Crumb, dateTime } from "../../components/ui";
import { CertificationStatusBadge, ProofLink } from "../parts";
import { reviewCertification } from "../actions";
export const metadata = { title: "Review certifications" };

const tabs = [
  [CertificationStatus.Pending, "Awaiting check"],
  [CertificationStatus.Verified, "Verified"],
  [CertificationStatus.Rejected, "Rejected"],
] as const;

export default async function ReviewCertifications({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const u = await member();
  if (!u) redirect("/sign-in?next=/certifications/review");
  if (!u.maintainer) notFound();
  const requested = (await searchParams).status;
  const status =
    tabs.find(([s]) => s === requested)?.[0] ?? CertificationStatus.Pending;
  const list = await listCertificationsToReview(status);
  return (
    <div className="narrow">
      <Crumb>Certifications</Crumb>
      <h1>Review certifications</h1>
      <p className="summary">
        Open each proof and confirm that it names the account holder and the
        certification. Credly badges issued to the account&apos;s own email
        address are verified automatically.
      </p>
      <nav className="nav nav-pills mb-3" aria-label="Certification status">
        {tabs.map(([s, label]) => (
          <Link
            key={s}
            href={"/certifications/review?status=" + s}
            className={"nav-link" + (s === status ? " active" : "")}
            aria-current={s === status ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {list.length === 0 ? (
        <p className="muted">Nothing here.</p>
      ) : (
        <ul className="list-unstyled">
          {list.map((c) => (
            <li key={c.id} className="surface mb-3">
              <div className="d-flex justify-content-between gap-3">
                <div>
                  <strong>{c.name}</strong>{" "}
                  <CertificationStatusBadge status={c.status} />
                  <div className="small-note">
                    {c.user_name} · {c.user_email} · added {dateTime(c.created)}
                  </div>
                  <div className="small-note">
                    <ProofLink c={c} />
                  </div>
                  {c.badge && (
                    <div className="small-note">
                      {c.badge.name ?? "Badge"}
                      {c.badge.issuer && ` by ${c.badge.issuer}`}
                      {c.badge.issuedOn &&
                        ` · issued ${c.badge.issuedOn.slice(0, 10)}`}
                      {c.badge.expires &&
                        ` · expires ${c.badge.expires.slice(0, 10)}`}
                      {c.badge.recipientMatches === false &&
                        " · issued to a different email address"}
                    </div>
                  )}
                  {c.review_note && (
                    <p className="small-note mb-0">Note: {c.review_note}</p>
                  )}
                </div>
              </div>
              {c.status === CertificationStatus.Pending && (
                <form action={reviewCertification} className="form-stack mt-2">
                  <input type="hidden" name="id" value={c.id} />
                  <label className="form-label" htmlFor={"note-" + c.id}>
                    Note to the contributor (shown if rejected)
                  </label>
                  <input
                    id={"note-" + c.id}
                    name="note"
                    maxLength={500}
                    className="form-control"
                  />
                  <div className="d-flex gap-2">
                    <button
                      className="btn btn-success"
                      name="decision"
                      value={CertificationStatus.Verified}
                    >
                      Verify
                    </button>
                    <button
                      className="btn btn-outline-danger"
                      name="decision"
                      value={CertificationStatus.Rejected}
                    >
                      Reject
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
