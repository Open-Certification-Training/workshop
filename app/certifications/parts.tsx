import { CertificationStatus } from "@/lib/certifications";
import type { CertificationRow } from "@/lib/data/certifications";

export function CertificationStatusBadge({
  status,
}: {
  status: CertificationRow["status"];
}) {
  const style =
    status === CertificationStatus.Verified
      ? "text-bg-success"
      : status === CertificationStatus.Rejected
        ? "text-bg-danger"
        : "text-bg-secondary";
  const label =
    status === CertificationStatus.Pending ? "Awaiting check" : status;
  return <span className={"badge " + style}>{label}</span>;
}

export function ProofLink({ c }: { c: CertificationRow }) {
  return c.kind === "pdf" ? (
    <a href={`/api/certifications/${c.id}/file`} target="_blank" rel="noopener">
      {c.file_name} ({Math.max(1, Math.round((c.file_size ?? 0) / 1024))} KB)
    </a>
  ) : (
    <a href={c.url!} target="_blank" rel="noopener noreferrer">
      {new URL(c.url!).hostname.replace(/^www\./, "")} badge
    </a>
  );
}
