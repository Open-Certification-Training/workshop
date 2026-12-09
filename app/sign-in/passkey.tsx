"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
export default function PasskeySignIn({ back }: { back: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function signIn() {
    setError("");
    if (!window.PublicKeyCredential) {
      setError("This browser does not support passkeys. Use an email link.");
      return;
    }
    setPending(true);
    const res = await authClient.signIn.passkey();
    if (res?.error) {
      setPending(false);
      setError(
        /cancel|abort|NotAllowed/i.test(JSON.stringify(res.error))
          ? "Passkey sign-in was canceled."
          : "That passkey could not sign you in. Use an email link instead.",
      );
      return;
    }
    window.location.assign(back);
  }
  return (
    <div>
      <button
        type="button"
        className="btn btn-outline-primary"
        onClick={signIn}
        disabled={pending}
      >
        Sign in with a passkey
      </button>
      {error && (
        <p role="alert" className="mt-2 mb-0">
          {error}
        </p>
      )}
    </div>
  );
}
