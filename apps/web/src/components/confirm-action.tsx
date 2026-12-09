import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";

/** A row action that asks before it runs, like removing someone's access. */
export function ConfirmAction({
  label,
  ariaLabel,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  label: string;
  /** The name a screen reader hears when the visible label repeats on every row. */
  ariaLabel?: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      onOpenChange={(open, details) => {
        if (!open && details.returnValue === "confirm") onConfirm();
      }}
    >
      <AlertDialogTrigger className="row-action" aria-label={ariaLabel}>
        {label}
      </AlertDialogTrigger>
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <div className="flex flex-col gap-2">
          <AlertDialogTitle className="m-0 text-xl leading-7 font-medium">{title}</AlertDialogTitle>
          <AlertDialogDescription className="m-0 text-sm leading-5 text-muted">
            {description}
          </AlertDialogDescription>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogClose className="row-action">Annuler</AlertDialogClose>
          <AlertDialogClose value="confirm" className="row-action row-action-strong">
            {confirmLabel}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
