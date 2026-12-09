/** The small wave that marks the track playing, the brand's "onde". */
export function PlayingWave() {
  return (
    <svg
      role="img"
      aria-label="En cours"
      width="18"
      height="12"
      viewBox="0 0 18 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      className="flex-none text-accent-text"
    >
      <path d="M1 6 Q3.25 0 5.5 6 T10 6 T14.5 6 T17 6" />
    </svg>
  );
}
