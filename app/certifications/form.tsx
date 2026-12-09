"use client";
import { startTransition, useActionState, useRef, useState } from "react";
import { addCertification } from "./actions";
import { COMMON_CERTIFICATIONS } from "@/lib/certifications";

export function AddCertification() {
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<"link" | "pdf">("link");
  const [message, action, pending] = useActionState(
    async (prev: string, f: FormData) => {
      const result = await addCertification(prev, f);
      if (!result) {
        form.current?.reset();
        setKind("link");
      }
      return result;
    },
    "",
  );
  return (
    <form
      ref={form}
      className="form-stack"
      // Submitted by hand: a form action would clear the fields even when the
      // server refuses the proof, losing what the contributor typed.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <div>
        <label htmlFor="cert-name" className="form-label">
          Certification
        </label>
        <input
          id="cert-name"
          name="name"
          required
          minLength={2}
          maxLength={120}
          list="cert-suggestions"
          placeholder="e.g. CompTIA Network+"
          className="form-control"
        />
        <datalist id="cert-suggestions">
          {COMMON_CERTIFICATIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <fieldset>
        <legend className="form-label">Proof</legend>
        <div className="form-check">
          <input
            className="form-check-input"
            type="radio"
            name="kind"
            id="kind-link"
            value="link"
            checked={kind === "link"}
            onChange={() => setKind("link")}
          />
          <label className="form-check-label" htmlFor="kind-link">
            Link to a digital badge (Credly or similar)
          </label>
        </div>
        <div className="form-check">
          <input
            className="form-check-input"
            type="radio"
            name="kind"
            id="kind-pdf"
            value="pdf"
            checked={kind === "pdf"}
            onChange={() => setKind("pdf")}
          />
          <label className="form-check-label" htmlFor="kind-pdf">
            Upload a PDF certificate
          </label>
        </div>
      </fieldset>
      {kind === "link" ? (
        <div>
          <label htmlFor="cert-url" className="form-label">
            Badge link
          </label>
          <input
            id="cert-url"
            name="url"
            type="url"
            required
            inputMode="url"
            placeholder="https://www.credly.com/badges/…"
            aria-describedby="cert-url-help"
            className="form-control"
          />
          <p id="cert-url-help" className="small-note muted mt-1 mb-0">
            Credly, Accredible, Badgr, CertMetrics or Microsoft Learn. A public
            Credly badge issued to this account&apos;s email address is verified
            instantly.
          </p>
        </div>
      ) : (
        <div>
          <label htmlFor="cert-file" className="form-label">
            PDF certificate
          </label>
          <input
            id="cert-file"
            name="file"
            type="file"
            required
            accept="application/pdf,.pdf"
            aria-describedby="cert-file-help"
            className="form-control"
          />
          <p id="cert-file-help" className="small-note muted mt-1 mb-0">
            Up to 5 MB. Only you and the maintainers who check it can open it.
          </p>
        </div>
      )}
      <button disabled={pending} className="btn btn-primary">
        {pending ? "Adding…" : "Add certification"}
      </button>
      {message && (
        <p role="alert" className="text-danger mb-0">
          {message}
        </p>
      )}
    </form>
  );
}
