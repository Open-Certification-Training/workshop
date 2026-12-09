// Reads public badge details from Credly's Open Badges 2.0 API, so a badge
// issued to the account's own email can be verified without a maintainer.
// Only fixed api.credly.com URLs are requested, built from a validated UUID.
import { createHash } from "node:crypto";
import type { BadgeDetails } from "./certifications";

type Recipient = {
  type?: string;
  identity?: string;
  hashed?: boolean;
  salt?: string;
};

/**
 * Open Badges recipients are "sha256$<hex>" of the email plus an optional
 * salt, or the plain address. Null when the badge is not issued to an email.
 */
export function recipientMatchesEmail(
  recipient: Recipient | undefined,
  email: string,
): boolean | null {
  if (!recipient?.identity || (recipient.type && recipient.type !== "email"))
    return null;
  const address = email.trim().toLowerCase();
  if (!recipient.hashed)
    return recipient.identity.trim().toLowerCase() === address;
  const [algorithm, digest] = recipient.identity.split("$");
  if (algorithm !== "sha256" || !digest) return null;
  const hash = createHash("sha256")
    .update(address + (recipient.salt ?? ""))
    .digest("hex");
  return hash === digest.toLowerCase();
}

const API = "https://api.credly.com/v1/obi/v2/badge_assertions/";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw Error(`Badge host returned ${res.status}.`);
  return res.json();
}

const text = (v: unknown) =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

/**
 * Details of a public Credly badge, or null when Credly cannot be reached or
 * the badge does not exist. The badge class and issuer are only fetched from
 * api.credly.com.
 */
export async function fetchCredlyBadge(
  id: string,
  email: string,
): Promise<BadgeDetails | null> {
  if (!uuid.test(id)) return null;
  try {
    const assertion = (await getJson(API + id)) as {
      badge?: unknown;
      issuedOn?: unknown;
      expires?: unknown;
      revoked?: unknown;
      recipient?: Recipient;
    };
    const details: BadgeDetails = {
      issuedOn: text(assertion.issuedOn),
      expires: text(assertion.expires),
      revoked: assertion.revoked === true,
      recipientMatches:
        recipientMatchesEmail(assertion.recipient, email) ?? undefined,
    };
    let badge = assertion.badge as
      { name?: unknown; issuer?: unknown } | string | undefined;
    if (
      typeof badge === "string" &&
      new URL(badge).hostname === "api.credly.com"
    )
      badge = (await getJson(badge)) as { name?: unknown; issuer?: unknown };
    if (badge && typeof badge === "object") {
      details.name = text(badge.name);
      let issuer = badge.issuer as { name?: unknown } | string | undefined;
      if (
        typeof issuer === "string" &&
        new URL(issuer).hostname === "api.credly.com"
      )
        issuer = (await getJson(issuer)) as { name?: unknown };
      if (issuer && typeof issuer === "object")
        details.issuer = text(issuer.name);
    }
    return details;
  } catch {
    return null;
  }
}
