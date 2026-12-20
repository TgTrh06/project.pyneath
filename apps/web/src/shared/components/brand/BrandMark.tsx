export function PyneathLogo({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="currentColor" />
      <rect
        x="7.5"
        y="7.5"
        width="10.5"
        height="13"
        rx="1.75"
        stroke="white"
        strokeOpacity="0.92"
        strokeWidth="2"
      />
      <rect
        x="14"
        y="11.5"
        width="10.5"
        height="13"
        rx="1.75"
        fill="currentColor"
        stroke="white"
        strokeWidth="2"
      />
      <path
        d="M17.2 18.2L19 20L22.2 16.5"
        stroke="#34D399"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
