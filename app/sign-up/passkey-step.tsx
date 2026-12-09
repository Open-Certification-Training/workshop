"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
export default function PasskeyStep({
  back,
  existing,
}: {
  back: string;
  existing: number;
}) {
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState("");
  async function create() {
    setError("");
    if (!window.PublicKeyCredential) {
      setError("This browser does not support passkeys.");
      return;
    }
    setState("working");
    const res = await authClient.passkey.addPasskey({
      name: "Question Workshop",
    });
    if (res?.error) {
      setState("idle");
      setError(
        /cancel|abort|NotAllowed/i.test(JSON.stringify(res.error))
          ? "Passkey creation was canceled. You can try again."
          : "The passkey could not be created. Please try again.",
      );
      return;
    }
    setState("done");
    window.location.assign(back);
  }
  return (
    <div className="form-stack">
      {existing > 0 && (
        <p className="mb-0">
          This account already has {existing} passkey
          {existing === 1 ? "" : "s"}. You can add one for this device.
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        onClick={create}
        disabled={state !== "idle"}
      >
        {state === "done" ? "Passkey created" : "Create passkey"}
      </button>
      {error && (
        <p role="alert" className="mb-0">
          {error}
        </p>
      )}
      <p className="small-note mb-0">
        <a href={back}>Skip for now</a>. You can still sign in with an email
        link.
      </p>
    </div>
  );
}
