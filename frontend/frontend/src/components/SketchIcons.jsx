export function FluxiaMark({ className = "w-7 h-7" }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      width="28"
      height="28"
      className={className}
      style={{ maxWidth: "100%", maxHeight: "100%" }}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="4" y="4" width="24" height="24" rx="6" className="text-[#FF6100]" fill="#FFF7ED" stroke="#FF6100" />
      <path d="M10 11h12M10 16h7M10 21h4" stroke="#0A1551" />
      <path d="M19 19l2.5 2.5 4.5-5" stroke="#FF6100" strokeWidth="2.2" />
    </svg>
  );
}

export function JotFlowLogo({ className = "w-8 h-8" }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      width="32"
      height="32"
      className={className}
      style={{ maxWidth: "100%", maxHeight: "100%" }}
    >
      <rect width="36" height="36" rx="10" fill="#0A1551" />
      <rect x="8" y="8" width="20" height="20" rx="5" fill="#FF6100" />
      <path d="M13 14h10M13 18h7M13 22h4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <circle cx="23" cy="22" r="3" fill="#10B981" />
      <path d="M22 22l.8.8 1.4-1.6" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SketchSparkle({ className = "w-5 h-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      width="20"
      height="20"
      className={className}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3c.4 4.2 1.8 5.6 6 6-4.2.4-5.6 1.8-6 6-.4-4.2-1.8-5.6-6-6 4.2-.4 5.6-1.8 6-6Z" />
      <path d="M5 16c.2 1.8.8 2.4 2.5 2.5-1.7.2-2.3.8-2.5 2.5-.2-1.7-.8-2.3-2.5-2.5 1.7-.1 2.3-.7 2.5-2.5Z" />
    </svg>
  );
}

export default { FluxiaMark, JotFlowLogo, SketchSparkle };
