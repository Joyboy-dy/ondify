/** A thin bar under a line of text while something is sent; the text says the percentage. */
export function ProgressLine({ percent }: { percent: number }) {
  return (
    <span aria-hidden="true" className="block h-0.5 rounded-full bg-line">
      <span className="block h-0.5 rounded-full bg-text" style={{ width: `${percent}%` }} />
    </span>
  );
}
