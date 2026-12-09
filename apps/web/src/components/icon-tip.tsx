import type { ComponentProps, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";

/** A round, quiet icon button: secondary actions that only need a glyph and a hint. */
export const iconButton =
  "grid size-9 flex-none place-items-center rounded-full text-text-2 hover:bg-hover hover:text-text aria-disabled:opacity-40 aria-disabled:hover:bg-transparent";

export const tipBox =
  "z-50 max-w-60 rounded-md bg-surface px-2 py-1 text-xs leading-4 text-text shadow-[0_8px_24px_rgb(0_0_0/0.35)] ring-1 ring-line";

type Props = ComponentProps<typeof TooltipTrigger> & {
  /** Names the button and shows on hover and focus. */
  label: string;
  side?: "top" | "bottom" | "left" | "right";
  children: ReactNode;
};

/** An icon-only button named by its tooltip. */
export function IconTip({ label, side, className = iconButton, children, ...props }: Props) {
  return (
    <Tooltip type="label">
      <TooltipTrigger className={className} {...props}>
        {children}
      </TooltipTrigger>
      <TooltipContent side={side} className={tipBox}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
