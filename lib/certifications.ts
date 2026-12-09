// Certification proofs: pure rules shared by the forms, the server actions,
// the badge fetcher and the tests. No server or Node imports.

export const CertificationStatus = {
  Pending: "Pending",
  Verified: "Verified",
  Rejected: "Rejected",
} as const;
export type CertificationStatus =
  (typeof CertificationStatus)[keyof typeof CertificationStatus];

/** Largest accepted PDF certificate. */
export const MAX_PDF_BYTES = 5 * 1024 * 1024;

/** Suggestions for the name field; any certification name is accepted. */
export const COMMON_CERTIFICATIONS = [
  "CompTIA A+",
  "CompTIA Network+",
  "CompTIA Security+",
  "CompTIA CySA+",
  "CompTIA PenTest+",
  "CompTIA CASP+ / SecurityX",
  "CompTIA Linux+",
  "CompTIA Cloud+",
  "CompTIA Server+",
  "Cisco CCNA",
  "Cisco CCNP",
  "(ISC)² CISSP",
  "(ISC)² SSCP",
  "ISACA CISM",
  "ISACA CISA",
  "AWS Certified Solutions Architect",
  "Microsoft Azure Administrator",
  "Google Cloud Associate Cloud Engineer",
];

/**
 * Hosts whose pages verify a digital badge or credential. Links elsewhere are
 * refused, so maintainers only open known verification sites.
 */
const BADGE_HOSTS = [
  "credly.com",
  "youracclaim.com",
  "credential.net",
  "accredible.com",
  "badgr.com",
  "badgr.io",
  "certmetrics.com",
  "learn.microsoft.com",
];

export function badgeHostAllowed(host: string) {
  const h = host.toLowerCase();
  return BADGE_HOSTS.some((b) => h === b || h.endsWith("." + b));
}

export type BadgeLinkCheck =
  | { ok: true; url: string; credlyId: string | null }
  | { ok: false; error: string };

const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Validates a badge link and extracts a Credly badge ID when there is one. */
export function checkBadgeLink(input: string): BadgeLinkCheck {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return {
      ok: false,
      error: "Enter the full badge link, starting with https://.",
    };
  }
  if (u.protocol !== "https:")
    return { ok: false, error: "The badge link must start with https://." };
  if (u.username || u.password || u.port)
    return { ok: false, error: "Enter the badge's public link." };
  if (!badgeHostAllowed(u.hostname))
    return {
      ok: false,
      error:
        "Use a link from Credly, Accredible, Badgr, CertMetrics or Microsoft Learn.",
    };
  u.hash = "";
  const host = u.hostname.toLowerCase();
  const credly =
    host.endsWith("credly.com") || host.endsWith("youracclaim.com")
      ? u.pathname.match(new RegExp("^/badges/(" + uuid.source + ")", "i"))
      : null;
  if (
    (host.endsWith("credly.com") || host.endsWith("youracclaim.com")) &&
    !credly
  )
    return {
      ok: false,
      error:
        "Use the badge's own Credly link, like https://www.credly.com/badges/….",
    };
  return {
    ok: true,
    url: u.toString(),
    credlyId: credly ? credly[1].toLowerCase() : null,
  };
}

/** A PDF starts with "%PDF-"; the browser's file type alone is not trusted. */
export function looksLikePdf(bytes: Uint8Array) {
  return (
    bytes.length >= 5 &&
    String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-"
  );
}

export function checkPdf(
  name: string,
  size: number,
  bytes: Uint8Array,
): string | null {
  if (size === 0) return "Choose a PDF certificate to upload.";
  if (size > MAX_PDF_BYTES) return "The PDF must be 5 MB or smaller.";
  if (!/\.pdf$/i.test(name) || !looksLikePdf(bytes))
    return "The certificate must be a PDF file.";
  return null;
}

export function checkCertificationName(name: string): string | null {
  if (name.length < 2) return "Enter the certification's name.";
  if (name.length > 120)
    return "Keep the certification name under 120 characters.";
  return null;
}

/** A safe download name: letters, digits, dots, dashes and underscores. */
export function safeFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[^\w.-]+/g, "_").slice(-100);
  return /\.pdf$/i.test(cleaned) ? cleaned : "certificate.pdf";
}

/** Details read from a badge host. */
export type BadgeDetails = {
  name?: string;
  issuer?: string;
  issuedOn?: string;
  expires?: string;
  revoked?: boolean;
  /** True when the badge's hashed recipient is the account's email address. */
  recipientMatches?: boolean;
};

/** Verified automatically: a current Credly badge issued to this email. */
export function autoVerified(badge: BadgeDetails | null) {
  if (!badge?.recipientMatches || badge.revoked) return false;
  return !badge.expires || new Date(badge.expires).getTime() > Date.now();
}
