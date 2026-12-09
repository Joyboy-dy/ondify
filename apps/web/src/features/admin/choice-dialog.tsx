import { useState } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import type { Choice, ChoiceKind } from "@ondify/shared";
import { PrimaryButton } from "@/components/primary-button";
import { ChoicePicker } from "./choice-picker";

/**
 * Asks for one genre, category or artist before acting on tracks, like "Ranger dans…".
 * `clearLabel` adds a second way out that acts with no choice at all ("Retirer le genre").
 */
export function ChoiceDialog({
  open,
  onOpenChange,
  title,
  description,
  kind,
  label,
  placeholder,
  confirmLabel,
  clearLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  kind: ChoiceKind;
  label: string;
  placeholder: string;
  confirmLabel: string;
  clearLabel?: string;
  onConfirm: (choice: Choice | null) => void;
}) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const finish = (picked: Choice | null) => {
    onOpenChange(false);
    onConfirm(picked);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next: boolean) => !next && setChoice(null)}
    >
      <DialogBackdrop />
      <DialogContent className="!w-[min(440px,calc(100vw-24px))]">
        <div className="flex flex-col gap-2">
          <DialogTitle className="m-0 text-xl leading-7 font-medium">{title}</DialogTitle>
          <DialogDescription className="m-0 text-sm leading-5 text-muted">
            {description}
          </DialogDescription>
        </div>
        <ChoicePicker
          kind={kind}
          label={label}
          placeholder={placeholder}
          value={choice}
          onChange={setChoice}
        />
        <div className="flex flex-wrap items-center gap-2">
          {clearLabel ? (
            <button type="button" onClick={() => finish(null)} className="row-action">
              {clearLabel}
            </button>
          ) : null}
          <span className="flex-1" />
          <DialogClose className="row-action">Annuler</DialogClose>
          <PrimaryButton
            type="button"
            focusableWhenDisabled
            disabled={!choice}
            onClick={() => choice && finish(choice)}
            className="!h-11"
          >
            {confirmLabel}
          </PrimaryButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
