/** Official brandmark file (public/brand), white on the dark theme. */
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
      <img src={`/brand/${name}-white.svg`} alt="Ondify" className="h-full w-auto" />
    </span>
  );
}
