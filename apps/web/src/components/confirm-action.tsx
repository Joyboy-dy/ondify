import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";

type Opened =
  /** A text button opens it; `ariaLabel` names it when the same label repeats on every row. */
  | { label: string; ariaLabel?: string; open?: never; onOpenChange?: never }
  /** Something else opens it, like a menu item or an icon. */
  | { label?: never; ariaLabel?: never; open: boolean; onOpenChange: (open: boolean) => void };

/** An action that asks before it runs, like removing someone's access. */
export function ConfirmAction({
  label,
  ariaLabel,
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: Opened & {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next, details) => {
        onOpenChange?.(next);
        if (!next && details.returnValue === "confirm") onConfirm();
      }}
    >
      {label !== undefined && (
        <AlertDialogTrigger className="row-action" aria-label={ariaLabel}>
          {label}
        </AlertDialogTrigger>
      )}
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
