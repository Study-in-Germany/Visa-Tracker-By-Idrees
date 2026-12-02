/** Platform marks for live German classes (Zoom and Google Meet), drawn as equal-size tiles. */

export function ZoomLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#0B5CFF" />
      <path d="M9 18a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z" fill="#fff" />
      <path d="m32 21.2 6.2-4.3a1 1 0 0 1 1.6.8v12.6a1 1 0 0 1-1.6.8L32 26.8Z" fill="#fff" />
    </svg>
  );
}

export function GoogleMeetLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#fff" />
      <g transform="translate(6.5 9.5) scale(0.4)">
        <path fill="#00832d" d="M49.5 36l8.53 9.75 11.47 7.33 2-17.02-2-16.64-11.74 6.24z" />
        <path fill="#0066da" d="M0 51.5V66c0 3.315 2.685 6 6 6h14.5l3-10.96-3-9.54-9.95-3z" />
        <path fill="#e94235" d="M20.5 0L0 20.5l10.55 3 9.95-3 2.95-9.41z" />
        <path fill="#2684fc" d="M20.5 20.5H0v31h20.5z" />
        <path fill="#00ac47" d="M82.6 8.68L69.5 19.42v33.66l13.16 10.79c1.97 1.54 4.85.135 4.85-2.37V11c0-2.535-2.945-3.925-4.91-2.32zM49.5 36v15.5h-29V72h43c3.315 0 6-2.685 6-6V53.08z" />
        <path fill="#ffba00" d="M63.5 0h-43v20.5h29V36l20-16.57V6c0-3.315-2.685-6-6-6z" />
      </g>
    </svg>
  );
}

/** Compact pair of equal tiles with a small gap so each logo stays clearly visible. */
export default function MeetingPlatformLogos({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" role="img" aria-label="Zoom and Google Meet">
      <span className="rounded-[10px]">
        <ZoomLogo size={size} />
      </span>
      <span className="rounded-[10px] shadow-[0_0_0_1px_rgba(21,21,21,0.12)]">
        <GoogleMeetLogo size={size} />
      </span>
    </span>
  );
}
