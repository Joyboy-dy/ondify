import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";

type List = { to: "/admin/bibliotheque" | "/admin/artistes"; label: string };

function BackLink({ list }: { list: List }) {
  return (
    <Link
      to={list.to}
      className="inline-flex items-center gap-2 text-sm leading-5 text-muted no-underline hover:text-text"
    >
      <ArrowLeftIcon size={18} aria-hidden="true" />
      {list.label}
    </Link>
  );
}

/** The top of a sheet: back to its list, Annuler, and the save button, which submits `form`.
 *  It stays off while there is nothing to save; the form checks `canSave` too (Enter submits). */
export function SheetHeader({
  list,
  form,
  pending,
  canSave,
  label = "Enregistrer",
}: {
  list: List;
  form: string;
  pending: boolean;
  canSave: boolean;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <BackLink list={list} />
      <Link
        to={list.to}
        className="ml-auto inline-flex h-10 items-center rounded-[10px] px-4 text-sm leading-5 font-medium text-text-2 no-underline hover:bg-hover hover:text-text"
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
export function SheetGone({ list, message }: { list: List; message: string }) {
  return (
    <div className="flex flex-col gap-4">
      <BackLink list={list} />
      <p role="alert" className="m-0 text-sm leading-5 text-danger">
        {message}
      </p>
    </div>
  );
}
