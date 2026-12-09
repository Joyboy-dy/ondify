import { Button } from "@ui-sdk/react/button";
import type { ComponentProps } from "react";

/** The Sable action of a list page, top right, like Importer or Nouvelle catégorie. */
export const primaryAction =
  "inline-flex h-10 flex-none items-center gap-2 rounded-[10px] border-0 bg-accent px-4 text-sm font-medium text-on-accent no-underline hover:brightness-105 aria-disabled:opacity-45";

/** The Sable action of a screen: one per screen. */
export function PrimaryButton({ className = "", ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      {...props}
      className={`h-[52px] rounded-[26px] border-0 bg-accent px-6 text-base font-medium text-on-accent hover:brightness-105 aria-disabled:opacity-45 aria-disabled:hover:brightness-100 disabled:opacity-45 ${className}`}
    />
  );
}
