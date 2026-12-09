import { CopyButton } from "@/components/copy-button";

/** A link just created: the only moment its address can be shown, since only its hash is kept. */
export function LinkReady({ url, note }: { url: string; note: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs leading-4 text-muted">Lien prêt</span>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span className="text-xl leading-7 font-medium [overflow-wrap:anywhere]">
          {url.replace(/^https?:\/\//, "")}
        </span>
        <CopyButton text={url} />
      </div>
      <p className="m-0 text-sm leading-5 text-muted">{note}</p>
    </div>
  );
}
