export function LogoMark() {
  return (
    <svg
      className="logo-mark"
      viewBox="5.75 6.25 20.75 19.25"
      width="28.03"
      height="26"
      aria-hidden="true"
      focusable="false"
    >
      <mask
        id="logo-mark-mask"
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="32"
        height="32"
      >
        <g transform="rotate(16 34.5 29)">
          <rect
            x="7"
            y="12.75"
            width="15"
            height="10.5"
            rx="2.3"
            fill="#fff"
            opacity="0.32"
          />
        </g>
        <g transform="rotate(5.5 34.5 29)">
          <rect
            x="7"
            y="12.75"
            width="15"
            height="10.5"
            rx="2.3"
            fill="#000"
            stroke="#000"
            strokeWidth="2.4"
          />
          <rect
            x="7"
            y="12.75"
            width="15"
            height="10.5"
            rx="2.3"
            fill="#fff"
            opacity="0.6"
          />
        </g>
        <g transform="rotate(-5 34.5 29)">
          <rect
            x="7"
            y="12.75"
            width="15"
            height="10.5"
            rx="2.3"
            fill="#000"
            stroke="#000"
            strokeWidth="2.4"
          />
          <rect x="7" y="12.75" width="15" height="10.5" rx="2.3" fill="#fff" />
          <path
            d="M11.4 18.2l2.1 2.1 4.1-4.5"
            strokeWidth="2.4"
            fill="none"
            stroke="#000"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </mask>
      <rect
        x="0"
        y="0"
        width="32"
        height="32"
        mask="url(#logo-mark-mask)"
        fill="currentColor"
      />
    </svg>
  );
}
