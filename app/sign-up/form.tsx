"use client";
import { useActionState } from "react";
import { signup } from "./actions";
export default function SignUpForm({ back }: { back: string }) {
  const [message, action, pending] = useActionState(signup, "");
  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="next" value={back} />
      <div>
        <label htmlFor="name" className="form-label">
          Public display name
        </label>
        <input
          id="name"
          name="name"
          required
          minLength={2}
          maxLength={60}
          autoComplete="nickname"
          aria-describedby="name-help"
          className="form-control"
        />
        <p id="name-help" className="small-note muted mt-1 mb-0">
          Shown with your proposals and comments. You can change it later.
        </p>
      </div>
      <div>
        <label htmlFor="email" className="form-label">
          Email address
        </label>
        <input
          id="email"
          type="email"
          name="email"
          required
          autoComplete="email"
          aria-describedby="email-help"
          className="form-control"
        />
        <p id="email-help" className="small-note muted mt-1 mb-0">
          Kept private. Used to confirm your account and for sign-in links.
        </p>
      </div>
      <button disabled={pending} className="btn btn-primary">
        Send confirmation link
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
