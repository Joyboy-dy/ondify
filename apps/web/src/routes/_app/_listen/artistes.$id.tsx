import { createFileRoute } from "@tanstack/react-router";
import { platformNames } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList, trackCount } from "@/features/listen/track-list";
import { getArtist } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/artistes/$id")({
  loader: ({ params }) => getArtist({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.artist.name ?? "Artiste"} · Ondify` }],
  }),
  component: ArtistPage,
});

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

function ArtistPage() {
  const page = Route.useLoaderData();
  const { id } = Route.useParams();
  if (!page) {
    // "audius:…": an artist of another platform, which may only be slow to answer.
    return (
      <GonePage
        message={
          id.includes(":")
            ? "Sa plateforme ne répond pas, ou ce compte n'existe plus. Réessaie dans un moment."
            : "Cet artiste a été supprimé."
        }
      />
    );
  }
  const { artist, tracks } = page;
  const source = { label: artist.name, href: `/artistes/${artist.id}` };
  return (
    <>
      <div className="flex flex-wrap items-end gap-8">
        <Artwork
          image={artist.photo}
          kind="photo"
          seed={artist.id}
          className="size-40 flex-none shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
        />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1">
          <span className="text-sm leading-5 text-text-2">
            {artist.platform ? `Artiste sur ${platformNames[artist.platform]}` : "Artiste"}
          </span>
          <h1 className="m-0 text-[32px] leading-10 font-medium md:text-[40px] md:leading-[48px]">
            {artist.name}
          </h1>
          <p className="m-0 text-sm leading-5 text-muted">
            {artist.platform ? "Ses morceaux les plus écoutés" : trackCount(tracks.length)}
          </p>
        </div>
      </div>
      {(artist.bio || artist.links.length > 0) && (
        <div className="-mt-2 flex max-w-[640px] flex-col gap-3">
          {artist.bio && <p className="m-0 whitespace-pre-line text-text-2">{artist.bio}</p>}
          {artist.links.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm leading-5">
              {artist.links.map((link) => (
                <li key={link}>
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className="text-text-2 hover:text-text"
                  >
                    {hostOf(link)}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <PlayAll tracks={tracks} source={source} />
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">Rien à écouter de cet artiste pour l'instant.</p>
      ) : (
        <TrackList tracks={tracks} source={source} />
      )}
    </>
  );
}
