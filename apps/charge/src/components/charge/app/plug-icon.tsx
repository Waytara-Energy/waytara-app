import * as React from "react";

/** A Type 2 charging connector seen from the front (flat top, seven pins), drawn like the lucide icons so it sits beside them. */
export function PlugType2({ className, strokeWidth = 1.6 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M5.8 4.3h12.4a9 9 0 1 1-12.4 0Z" />
      <circle cx="9.6" cy="7.4" r="1.25" />
      <circle cx="14.4" cy="7.4" r="1.25" />
      <circle cx="7.4" cy="11.2" r="1.25" />
      <circle cx="12" cy="11.2" r="1.25" />
      <circle cx="16.6" cy="11.2" r="1.25" />
      <circle cx="9.6" cy="15" r="1.25" />
      <circle cx="14.4" cy="15" r="1.25" />
    </svg>
  );
}
