import { Button } from "@ui-sdk/react/button";
import type { ComponentProps } from "react";

/** The Sable action of a screen: one per screen. */
export function PrimaryButton({ className = "", ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      {...props}
      className={`h-[52px] rounded-[26px] border-0 bg-accent px-6 text-base font-medium text-on-accent hover:brightness-105 aria-disabled:opacity-45 aria-disabled:hover:brightness-100 disabled:opacity-45 ${className}`}
    />
  );
}
