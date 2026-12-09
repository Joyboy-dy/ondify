import { platformNames, type DiscoverShelf } from "@ondify/shared";
import { TrackList } from "@/features/listen/track-list";
import type { QueueSource } from "@/features/player/queue";

/** The tracks of each platform side by side, then the credit their terms ask for. */
export function DiscoverShelves({
  shelves,
  source,
  searched = "",
}: {
  shelves: DiscoverShelf[];
  source: QueueSource;
  searched?: string;
}) {
  if (shelves.length === 0) {
    return (
      <p className="m-0 text-muted">
        Les autres plateformes ne répondent pas pour l'instant. Réessaie dans un moment.
      </p>
    );
  }
  const names = shelves.map((shelf) => platformNames[shelf.platform]);
  return (
    <>
      <div className="flex flex-wrap gap-10">
        {shelves.map((shelf) => (
          <Shelf key={shelf.platform} shelf={shelf} searched={searched} source={source} />
        ))}
      </div>
      <p className="m-0 text-xs leading-4 text-muted">
        Morceaux fournis par {names.join(" et ")}. Chacun garde la licence choisie par son artiste :
        la flèche ouvre sa page.
      </p>
    </>
  );
}

function Shelf({
  shelf,
  searched,
  source,
}: {
  shelf: DiscoverShelf;
  searched: string;
  source: QueueSource;
}) {
  const name = platformNames[shelf.platform];
  const id = `shelf-${shelf.platform}`;
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
      <h2 id={id} className="m-0 text-xl leading-7 font-medium">
        {searched ? `Sur ${name}` : `Cette semaine sur ${name}`}
      </h2>
      {shelf.failed ? (
        <p className="m-0 text-muted">
          {name} ne répond pas pour l'instant. Réessaie dans un moment.
        </p>
      ) : shelf.tracks.length === 0 ? (
        <p className="m-0 text-muted">
          {searched ? `Rien sur ${name} pour « ${searched} ».` : `Rien sur ${name} pour l'instant.`}
        </p>
      ) : (
        <TrackList tracks={shelf.tracks} source={source} />
      )}
    </section>
  );
}
