import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  autoVerified,
  checkBadgeLink,
  checkCertificationName,
  checkPdf,
  MAX_PDF_BYTES,
  safeFileName,
} from "../../lib/certifications";
import { recipientMatchesEmail } from "../../lib/badges";

const id = "171b6416-2c38-4e0e-ab4b-4fca7ea570b5";

test("Credly badge links yield the badge ID", () => {
  for (const url of [
    `https://www.credly.com/badges/${id}`,
    `https://credly.com/badges/${id.toUpperCase()}/public_url`,
    `https://www.youracclaim.com/badges/${id}#share`,
  ]) {
    const r = checkBadgeLink(url);
    assert.ok(r.ok, url);
    assert.equal(r.ok && r.credlyId, id);
  }
});

test("other credential hosts are accepted without a Credly ID", () => {
  for (const url of [
    "https://www.credential.net/abc123",
    "https://eu.badgr.com/public/assertions/xyz",
    "https://www.certmetrics.com/comptia/public/verification.aspx?code=ABC",
    "https://learn.microsoft.com/api/credentials/share/en-us/me/123",
  ]) {
    const r = checkBadgeLink(url);
    assert.ok(r.ok, url);
    assert.equal(r.ok && r.credlyId, null);
  }
});

test("unsafe or unknown badge links are refused", () => {
  for (const url of [
    "not a url",
    `http://www.credly.com/badges/${id}`,
    "https://example.com/badge",
    "https://credly.com.evil.test/badges/x",
    "https://evilcredly.com/badges/x",
    `https://user:pw@www.credly.com/badges/${id}`,
    `https://www.credly.com:8443/badges/${id}`,
    "https://www.credly.com/users/someone",
  ])
    assert.equal(checkBadgeLink(url).ok, false, url);
});

test("PDF uploads are checked by size, name and content", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7\n...");
  assert.equal(checkPdf("cert.pdf", pdf.length, pdf), null);
  assert.equal(checkPdf("CERT.PDF", pdf.length, pdf), null);
  assert.match(checkPdf("cert.pdf", 0, pdf)!, /Choose/);
  assert.match(checkPdf("cert.pdf", MAX_PDF_BYTES + 1, pdf)!, /5 MB/);
  assert.match(checkPdf("cert.png", pdf.length, pdf)!, /PDF/);
  const html = new TextEncoder().encode("<html><script>");
  assert.match(checkPdf("cert.pdf", html.length, html)!, /PDF/);
});

test("certification names have sensible lengths", () => {
  assert.equal(checkCertificationName("CompTIA Network+"), null);
  assert.ok(checkCertificationName("A"));
  assert.ok(checkCertificationName("x".repeat(121)));
});

test("download names are sanitized", () => {
  assert.equal(safeFileName("My Cert (2024).pdf"), "My_Cert_2024_.pdf");
  assert.equal(safeFileName("../../etc/passwd.pdf"), "passwd.pdf");
  assert.equal(safeFileName('x".pdf'), "x_.pdf");
  assert.equal(safeFileName("noext"), "certificate.pdf");
});

test("badge recipients match the account email by hash", () => {
  const email = "Person@Example.test";
  const hash = createHash("sha256").update("person@example.test").digest("hex");
  assert.equal(
    recipientMatchesEmail(
      { type: "email", hashed: true, identity: "sha256$" + hash },
      email,
    ),
    true,
  );
  const salted = createHash("sha256")
    .update("person@example.test" + "pepper")
    .digest("hex");
  assert.equal(
    recipientMatchesEmail(
      {
        type: "email",
        hashed: true,
        salt: "pepper",
        identity: "sha256$" + salted,
      },
      email,
    ),
    true,
  );
  assert.equal(
    recipientMatchesEmail(
      { type: "email", hashed: true, identity: "sha256$" + hash },
      "other@example.test",
    ),
    false,
  );
  assert.equal(
    recipientMatchesEmail(
      { type: "email", hashed: false, identity: "person@example.test" },
      email,
    ),
    true,
  );
  assert.equal(
    recipientMatchesEmail({ type: "url", identity: "x" }, email),
    null,
  );
  assert.equal(recipientMatchesEmail(undefined, email), null);
});

test("only current badges issued to the account verify automatically", () => {
  assert.equal(autoVerified({ recipientMatches: true }), true);
  assert.equal(autoVerified({ recipientMatches: false }), false);
  assert.equal(autoVerified(null), false);
  assert.equal(autoVerified({ recipientMatches: true, revoked: true }), false);
  assert.equal(
    autoVerified({ recipientMatches: true, expires: "2000-01-01" }),
    false,
  );
  assert.equal(
    autoVerified({ recipientMatches: true, expires: "2999-01-01" }),
    true,
  );
});
