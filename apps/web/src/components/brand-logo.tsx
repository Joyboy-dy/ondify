/** Official brandmark files (public/brand): white on dark, black on light. */
export function BrandLogo({
  kind = "primary",
  className,
}: {
  kind?: "primary" | "symbol";
  className?: string;
}) {
  const name = kind === "primary" ? "ondify-logo-primary" : "ondify-symbol";
  return (
    <span className={className}>
      <img src={`/brand/${name}-white.svg`} alt="Ondify" className="logo-on-dark h-full w-auto" />
      <img src={`/brand/${name}-black.svg`} alt="Ondify" className="logo-on-light h-full w-auto" />
    </span>
  );
}
