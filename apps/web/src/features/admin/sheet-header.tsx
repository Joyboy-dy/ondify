import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTip } from "@/components/icon-tip";

/** Where Annuler and the back link lead: a list, or the sheet a page belongs to. */
export type SheetList =
  | { to: "/admin/bibliotheque" | "/admin/artistes"; label: string }
  | { to: "/admin/bibliotheque/$id"; params: { id: string }; label: string };

function BackLink({ list }: { list: SheetList }) {
  return (
    <Link
      to={list.to}
      params={"params" in list ? list.params : undefined}
      className="inline-flex items-center gap-2 text-sm leading-5 text-muted no-underline hover:text-text"
    >
      <ArrowLeftIcon size={18} aria-hidden="true" />
      {list.label}
    </Link>
  );
}

/** Deleting the record: a trash icon that asks first. */
export type SheetRemove = {
  label: string;
  title: string;
  description: string;
  onConfirm: () => void;
};

function RemoveButton({ remove }: { remove: SheetRemove }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <IconTip label={remove.label} onClick={() => setAsking(true)} className={iconDanger}>
        <TrashIcon size={20} aria-hidden="true" />
      </IconTip>
      <ConfirmAction
        open={asking}
        onOpenChange={setAsking}
        title={remove.title}
        description={remove.description}
        confirmLabel="Supprimer"
        onConfirm={remove.onConfirm}
      />
    </>
  );
}

const iconDanger =
  "grid size-10 flex-none place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-danger";

/** The top of a sheet: back to its list, the trash, Annuler, and the save button, which submits
 *  `form`. It stays off while there is nothing to save; the form checks `canSave` too (Enter). */
export function SheetHeader({
  list,
  form,
  pending,
  canSave,
  label = "Enregistrer",
  remove,
}: {
  list: SheetList;
  form: string;
  pending: boolean;
  canSave: boolean;
  label?: string;
  remove?: SheetRemove;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <BackLink list={list} />
      <span className="ml-auto" />
      {remove ? <RemoveButton remove={remove} /> : null}
      <Link
        to={list.to}
        params={"params" in list ? list.params : undefined}
        className="inline-flex h-10 items-center rounded-[10px] px-4 text-sm leading-5 font-medium text-text-2 no-underline hover:bg-hover hover:text-text"
      >
        Annuler
      </Link>
      <button
        type="submit"
        form={form}
        aria-disabled={pending || !canSave || undefined}
        className="h-10 rounded-[10px] border-0 bg-accent px-5 text-sm font-medium text-on-accent hover:brightness-105 aria-disabled:opacity-45 aria-disabled:hover:brightness-100"
      >
        {pending ? "Enregistrement…" : label}
      </button>
    </div>
  );
}

/** A sheet that could not be read: the record is gone, or the server does not answer. */
export function SheetGone({ list, message }: { list: SheetList; message: string }) {
  return (
    <div className="flex flex-col gap-4">
      <BackLink list={list} />
      <p role="alert" className="m-0 text-sm leading-5 text-danger">
        {message}
      </p>
    </div>
  );
}
