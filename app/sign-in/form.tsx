"use client";
import { useActionState } from "react";
import { signin } from "./actions";
export default function SignInForm({ back }: { back: string }) {
  const [message, action, pending] = useActionState(signin, "");
  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="next" value={back} />
      <div>
        <label htmlFor="email" className="form-label">
          Email address
        </label>
        <input
          id="email"
          type="email"
          name="email"
          autoComplete="email"
          required
          className="form-control"
        />
      </div>
      <div>
        <label htmlFor="name" className="form-label">
          Public display name
        </label>
        <input
          id="name"
          name="name"
          className="form-control"
          autoComplete="nickname"
          aria-describedby="name-help"
          maxLength={60}
        />
        <p id="name-help" className="small-note muted mt-1 mb-0">
          Only used the first time you sign in. Leave blank if you already have
          an account.
        </p>
      </div>
      <button disabled={pending} className="btn btn-primary">
        Send sign-in link
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
