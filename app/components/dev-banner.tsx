// Matches the development notice at the top of app.certprep.org.
export function DevBanner() {
  return (
    <div className="dev-banner" role="status">
      <div className="wrap dev-banner-inner">
        <svg
          className="dev-banner-icon"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9.6 2.4a3.2 3.2 0 0 0-3.9 4.1L2.3 9.9a1.4 1.4 0 0 0 2 2l3.4-3.4a3.2 3.2 0 0 0 4.1-3.9L10 6.4 8.2 5.8 7.6 4z" />
        </svg>
        <p className="dev-banner-text">
          <strong>Under development.</strong> Bugs and broken features may
          exist!
        </p>
      </div>
    </div>
  );
}
