import { useState } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { FormAlert } from "@/components/form-alert";
import { PrimaryButton } from "@/components/primary-button";
import { useSubmit } from "@/lib/use-submit";

/** Names something new or renames it, like a playlist or a genre. `save` returns the error to
 *  show, or null. */
export function NameDialog({
  open,
  onOpenChange,
  title,
  name = "",
  saveLabel,
  maxLength = 60,
  save,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  name?: string;
  saveLabel: string;
  maxLength?: number;
  save: (name: string) => Promise<string | null>;
}) {
  const [text, setText] = useState(name);
  const submit = useSubmit(async (form) => {
    const error = await save(String(form.get("name") ?? "").trim());
    if (!error) onOpenChange(false);
    return error;
  });
  const unchanged = text.trim() === "" || text.trim() === name;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      // Once closed, the next opening starts from the current name again.
      onOpenChangeComplete={(next) => !next && setText(name)}
    >
      <DialogBackdrop />
      <DialogContent className="!w-[min(440px,calc(100vw-24px))]">
        <DialogTitle className="m-0 text-xl leading-7 font-medium">{title}</DialogTitle>
        <form method="post" onSubmit={submit.onSubmit} className="flex flex-col gap-5">
          <Field name="name">
            <FieldLabel>Nom</FieldLabel>
            <Input
              value={text}
              onValueChange={(value: string) => setText(value)}
              required
              maxLength={maxLength}
              autoComplete="off"
              autoFocus
            />
            <FieldError match="valueMissing">Donne-lui un nom.</FieldError>
          </Field>
          <FormAlert message={submit.error} />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <DialogClose className="row-action">Annuler</DialogClose>
            <PrimaryButton
              type="submit"
              focusableWhenDisabled
              disabled={unchanged || submit.pending}
              className="!h-11"
            >
              {saveLabel}
            </PrimaryButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
