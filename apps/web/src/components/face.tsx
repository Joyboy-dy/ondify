/** A person's face, drawn by the API from their account id: the same one on the web and the
 *  phone. Decorative. */
export function Face({ seed, className }: { seed: string; className: string }) {
  return (
    <img
      src={`/api/faces/${encodeURIComponent(seed)}`}
      alt=""
      decoding="async"
      className={`${className} rounded-full bg-surface`}
    />
  );
}
