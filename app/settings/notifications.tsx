import { saveNotifications } from "./notification-actions";
export function EmailNotifications({ enabled }: { enabled: boolean }) {
  return (
    <section className="section-block">
      <h2>Email notifications</h2>
      <form action={saveNotifications} className="form-stack">
        <div className="form-check">
          <input
            className="form-check-input"
            type="checkbox"
            id="email-notifications"
            name="email"
            defaultChecked={enabled}
          />
          <label className="form-check-label" htmlFor="email-notifications">
            Email me about review decisions and publication of my proposals, new
            comments in discussions I took part in, and submissions waiting for
            my review
          </label>
        </div>
        <p className="small-note">
          You are never emailed about your own actions. Sign-in links are always
          sent.
        </p>
        <div>
          <button className="btn btn-outline-secondary">
            Save email preferences
          </button>
        </div>
      </form>
    </section>
  );
}
