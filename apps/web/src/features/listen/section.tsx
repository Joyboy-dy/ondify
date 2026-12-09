import type { ReactNode } from "react";

export const pageTitle = "m-0 text-[28px] leading-[34px] font-medium [overflow-wrap:anywhere]";
export const sectionTitle = "m-0 text-xl leading-7 font-medium";
export const seeAll =
  "flex-none text-sm leading-5 font-medium text-muted no-underline hover:text-text hover:underline";

/** A titled block of a page, with "Tout voir" when it shows only the first of a list. */
export function Section({
  id,
  title,
  more,
  className = "",
  children,
}: {
  id: string;
  title: string;
  /** A link to the whole list. */
  more?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className={`flex min-w-0 flex-col gap-4 ${className}`}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`${id}-title`} className={sectionTitle}>
          {title}
        </h2>
        {more}
      </div>
      {children}
    </section>
  );
}
