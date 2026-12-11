import { useState } from "react";
import { ArrowCircleDownIcon, DownloadSimpleIcon } from "@phosphor-icons/react/ssr";
import type { TrackCard } from "@ondify/shared";
import { ConfirmAction } from "@/components/confirm-action";
import { quietButton } from "@/components/quiet-button";
import { showPlayerMessage } from "@/features/player/player-store";
import { useOnline } from "@/lib/use-online";
import {
  downloadTracks,
  removeDownloads,
  useDownloads,
  useFetching,
  waitingLabel,
} from "./downloads";

/** Beside "Tout lire" on a category or an artist: keeps the whole list on this device. */
export function DownloadAll({ tracks }: { tracks: TrackCard[] }) {
  const items = useDownloads();
  const online = useOnline();
  const fetching = useFetching();
  const [message, setMessage] = useState<string | null>(null);
  if (tracks.length === 0) return null;
  const ids = new Set(tracks.map((track) => track.id));
  const mine = items.filter((item) => ids.has(item.track.id));
  const done = mine.filter((item) => item.state === "done").length;
  const start = async () => {
    setMessage(null);
    setMessage(await downloadTracks(tracks));
  };

  let state;
  if (done === tracks.length) {
    state = (
      <>
        <span className="inline-flex items-center gap-2 text-sm leading-5 text-text-2">
          <ArrowCircleDownIcon
            weight="fill"
            size={18}
            aria-hidden="true"
            className="text-accent-text"
          />
          Sur cet appareil
        </span>
        <ConfirmAction
          label="Retirer de l'appareil"
          title="Retirer ces morceaux de l'appareil ?"
          description="Tu ne pourras plus les écouter sans réseau. Tu pourras les télécharger à nouveau."
          confirmLabel="Retirer"
          onConfirm={() => void removeDownloads([...ids])}
        />
      </>
    );
  } else if (mine.length > done && (fetching || !online)) {
    state = (
      <span role="status" className="text-sm leading-5 text-text-2">
        {online ? `Téléchargement… ${done} sur ${tracks.length}` : waitingLabel(false, fetching)}
      </span>
    );
  } else {
    // Also after a download that was cut short: the button takes it up where it stopped.
    state = (
      <button type="button" onClick={() => void start()} className={`${quietButton} h-11`}>
        <DownloadSimpleIcon size={18} aria-hidden="true" />
        {mine.length > done ? "Reprendre le téléchargement" : "Télécharger"}
      </button>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">{state}</div>
      {message && (
        <p role="status" className="m-0 basis-full text-sm leading-5 text-text-2">
          {message}
        </p>
      )}
    </>
  );
}

const icon =
  "grid size-10 shrink-0 place-items-center rounded-[10px] border-0 bg-transparent hover:bg-hover disabled:opacity-50 disabled:hover:bg-transparent";

/** In the player: keeps the track that plays on this device, or takes it off. */
export function DownloadTrack({ track }: { track: TrackCard }) {
  const item = useDownloads().find((each) => each.track.id === track.id);
  const [asking, setAsking] = useState(false);
  const online = useOnline();
  const fetching = useFetching();
  // On its way, or held until the network is back; cut short, the button starts it again.
  const coming = item !== undefined && (fetching || !online);
  if (item?.state === "done") {
    // One click too many would lose it for the next trip without network: it asks first.
    return (
      <>
        <button
          type="button"
          onClick={() => setAsking(true)}
          aria-label="Sur cet appareil, retirer"
          className={`${icon} text-accent-text`}
        >
          <ArrowCircleDownIcon weight="fill" size={20} aria-hidden="true" />
        </button>
        <ConfirmAction
          open={asking}
          onOpenChange={setAsking}
          title={`Retirer « ${track.title} » de l'appareil ?`}
          description="Tu ne pourras plus l'écouter sans réseau. Tu pourras le télécharger à nouveau."
          confirmLabel="Retirer"
          onConfirm={() => void removeDownloads([track.id])}
        />
      </>
    );
  }
  return (
    <button
      type="button"
      disabled={coming}
      onClick={() =>
        void downloadTracks([track]).then((message) => message && showPlayerMessage(message))
      }
      aria-label={coming ? waitingLabel(online, fetching) : "Télécharger ce morceau"}
      className={`${icon} text-text-2 hover:text-text`}
    >
      <DownloadSimpleIcon size={20} aria-hidden="true" />
    </button>
  );
}
