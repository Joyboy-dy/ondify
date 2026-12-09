import { useRouter } from "@tanstack/react-router";
import { quietButton } from "@/components/quiet-button";
import { useOnline } from "@/lib/use-online";

/** Shown when a page cannot load. Without network, it leads to what is kept on the device. */
export function PageError() {
  const router = useRouter();
  const online = useOnline();
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-16">
      <h1 className="m-0 text-[28px] leading-[34px] font-medium">
        {online ? "Cette page ne s'affiche pas" : "Pas de réseau"}
      </h1>
      <p className="m-0 text-text-2">
        {online
          ? "Une erreur est survenue. Réessaie dans un instant."
          : "Les morceaux téléchargés se lisent quand même, dans Hors ligne."}
      </p>
      {online ? (
        <button
          type="button"
          onClick={() => void router.invalidate()}
          className={`${quietButton} self-start`}
        >
          Réessayer
        </button>
      ) : (
        // A full load: the service worker answers it with the page kept for offline use.
        <a href="/hors-ligne" className={`${quietButton} self-start no-underline`}>
          Ouvrir Hors ligne
        </a>
      )}
    </div>
  );
}
