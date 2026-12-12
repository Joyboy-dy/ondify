/** Official brandmark file (public/brand): the name in white, the symbol as its own two-colour tile. */
export function BrandLogo({
  kind = "primary",
  className,
}: {
  kind?: "primary" | "symbol";
  className?: string;
}) {
  const file = kind === "primary" ? "ondify-logo-primary-white" : "ondify-symbol-color";
  return (
    <span className={className}>
      <img src={`/brand/${file}.svg`} alt="Ondify" className="h-full w-auto" />
    </span>
  );
}
