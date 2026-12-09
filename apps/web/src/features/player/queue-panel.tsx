import { DotsSixVerticalIcon } from "@phosphor-icons/react/ssr";
import { formatDuration } from "@ondify/shared";
import { createParts } from "@ui-sdk/react/primitive";
import { Artwork } from "@/components/artwork";
import { Marquee } from "@/components/marquee";
import { jumpTo, reorder, usePlayer } from "./player-store";
import { queueOrder } from "./queue-order";
import { PlayingWave } from "./playing-wave";

const parts = createParts(queueOrder, { root: "ol", item: "li", handle: "button" });

/** "À suivre": the track playing, then the ones after it, in an order the listener can change. */
export function QueuePanel({ className = "" }: { className?: string }) {
  const queue = usePlayer((s) => s.queue);
  const current = queue?.tracks[queue.index];
  if (!queue || !current) return null;
  const upcoming = queue.tracks.slice(queue.index + 1);
  const byId = new Map(upcoming.map((track) => [track.id, track]));

  return (
    <aside
      aria-labelledby="queue-title"
      className={`glass flex min-h-0 flex-col gap-4 rounded-2xl px-3 pt-5 pb-4 ${className}`}
    >
      <div className="flex items-baseline justify-between gap-3 px-2">
        <h2 id="queue-title" className="m-0 text-xl leading-7 font-medium">
          À suivre
        </h2>
        <span className="truncate text-xs leading-4 text-text-2">depuis {queue.source.label}</span>
      </div>
      <div data-marquee-host className="flex items-center gap-3 rounded-[10px] bg-selected p-2">
        <Artwork
          image={current.cover}
          kind="cover"
          seed={current.id}
          className="size-11 flex-none !rounded-md"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <Marquee text={current.title} className="text-sm leading-5 font-medium" />
          <span className="text-xs leading-4 text-text-2">En cours</span>
        </div>
        <PlayingWave />
      </div>
      {upcoming.length > 0 && (
        <>
          <p className="m-0 px-2 text-xs leading-4 text-text-2">
            Ensuite · glisse pour changer l'ordre
          </p>
          <span id="queue-keys" className="sr-only">
            Espace pour prendre le morceau, flèches pour le déplacer, Espace pour le poser.
          </span>
          <parts.Root
            value={upcoming.map((track) => track.id)}
            onValueChange={reorder}
            label={(id) => byId.get(id)?.title}
            // A dragged track moves up and down only, so nothing spills sideways.
            className="fade-y -mt-2 m-0 flex min-h-0 list-none flex-col gap-0.5 overflow-x-hidden overflow-y-auto p-0"
          >
            {(state) =>
              state.order.map((id) => {
                const track = byId.get(id);
                if (!track) return null;
                return (
                  <parts.Item
                    key={id}
                    value={id}
                    className="flex items-center gap-2 rounded-[10px] py-1.5 pr-2 hover:bg-hover data-dragging:relative data-dragging:z-10 data-dragging:bg-surface data-dragging:shadow-lg data-dragging:[translate:0_var(--drag-y,0)] data-moving:bg-selected"
                  >
                    <parts.Handle
                      value={id}
                      aria-label={`Déplacer ${track.title}`}
                      aria-describedby="queue-keys"
                      className="grid h-10 w-7 flex-none cursor-grab place-items-center rounded-md text-muted hover:text-text active:cursor-grabbing"
                    >
                      <DotsSixVerticalIcon size={18} weight="bold" aria-hidden="true" />
                    </parts.Handle>
                    <button
                      type="button"
                      onClick={() => jumpTo(queue.tracks.findIndex((item) => item.id === id))}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <Artwork
                        image={track.cover}
                        kind="cover"
                        seed={track.id}
                        className="size-10 flex-none !rounded-md"
                      />
                      <Marquee text={track.title} className="text-sm leading-5" />
                    </button>
                    <span className="text-xs leading-4 text-text-2 tabular-nums">
                      {formatDuration(track.durationMs)}
                    </span>
                  </parts.Item>
                );
              })
            }
          </parts.Root>
        </>
      )}
    </aside>
  );
}
