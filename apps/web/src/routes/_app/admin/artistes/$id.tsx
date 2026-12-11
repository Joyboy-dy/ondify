import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import type { ArtistInput, ArtistSheet, ImageView } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { FormAlert } from "@/components/form-alert";
import { ImagePicker } from "@/features/admin/image-picker";
import { SheetGone, SheetHeader } from "@/features/admin/sheet-header";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getArtistSheet } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/artistes/$id")({
  loader: ({ params }) => getArtistSheet({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Artiste"} · Admin · Ondify` }],
  }),
  component: ArtistPage,
});

const MAX_LINKS = 5;

const LIST = { to: "/admin/artistes", label: "Artistes" } as const;

function ArtistPage() {
  const artist = Route.useLoaderData();
  if (!artist) {
    return (
      <SheetGone
        list={LIST}
        message="Cet artiste n'existe plus, ou le serveur ne répond pas. Retourne à la liste."
      />
    );
  }
  return <ArtistForm key={artist.id} artist={artist} />;
}

function ArtistForm({ artist }: { artist: ArtistSheet }) {
  const navigate = useNavigate();
  const [name, setName] = useState(artist.name);
  // Each line keeps a key of its own: two lines can hold the same address, or none yet.
  const [links, setLinks] = useState(() =>
    (artist.links.length > 0 ? artist.links : [""]).map((url) => ({
      key: crypto.randomUUID(),
      url,
    })),
  );
  const [bio, setBio] = useState(artist.bio);
  const [photo, setPhoto] = useState<ImageView | null>(artist.photo);
  const [error, setError] = useState<string | null>(null);

  const filledLinks = links.map((link) => link.url.trim()).filter(Boolean);
  const canSave =
    name !== artist.name || bio !== artist.bio || filledLinks.join(" ") !== artist.links.join(" ");

  const save = useSubmit(async () => {
    const sheet: ArtistInput = { name, bio, links: filledLinks };
    const result = await callApi(`/admin/artists/${artist.id}`, sheet, "PUT");
    if (!result.ok) return result.message;
    await navigate({ to: "/admin/artistes" });
    return null;
  });

  const remove = async () => {
    const result = await callApi(`/admin/artists/${artist.id}`, undefined, "DELETE");
    if (!result.ok) return setError(result.message);
    await navigate({ to: "/admin/artistes" });
  };

  return (
    <>
      <SheetHeader
        list={LIST}
        form="artist-sheet"
        pending={save.pending}
        canSave={canSave}
        remove={{
          label: "Supprimer l'artiste",
          title: `Supprimer ${artist.name} ?`,
          description:
            "Sa fiche et sa photo disparaissent. Ses morceaux restent dans la bibliothèque, sans artiste.",
          onConfirm: () => void remove(),
        }}
      />

      <h1 className="m-0 text-[28px] leading-[34px] font-medium [overflow-wrap:anywhere]">
        {name.trim() || artist.name}
      </h1>

      <FormAlert message={save.error ?? error} />

      <div className="flex flex-wrap items-start gap-10">
        <div className="flex w-full max-w-[200px] flex-col gap-3">
          <Artwork image={photo} kind="photo" seed={artist.id} className="aspect-square w-full" />
          <ImagePicker
            label="Changer la photo"
            title="Photo de l'artiste"
            description="Les photos viennent de Deezer et de Wikimedia Commons, avec leur crédit. Tu peux aussi envoyer la tienne."
            fields={[{ name: "name", label: "Nom", value: name }]}
            path={`/admin/artists/${artist.id}/photo`}
            round
            onChanged={(image) => {
              setPhoto(image);
              setError(null);
            }}
          />
          {photo?.credit ? (
            <p className="m-0 text-xs leading-4 text-muted [overflow-wrap:anywhere]">
              {photo.credit}
            </p>
          ) : null}
        </div>

        <form
          id="artist-sheet"
          method="post"
          onSubmit={(event) => {
            if (canSave) void save.onSubmit(event);
            else event.preventDefault();
          }}
          className="flex min-w-0 flex-[1_1_420px] flex-col gap-5"
        >
          <Field>
            <FieldLabel>Nom</FieldLabel>
            <Input
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              required
              maxLength={120}
              autoComplete="off"
            />
            <FieldError match="valueMissing">Donne un nom à l'artiste.</FieldError>
          </Field>

          <Field name="bio">
            <FieldLabel>Quelques mots</FieldLabel>
            <Textarea
              value={bio}
              onChange={(event) => setBio(event.currentTarget.value)}
              maxLength={2000}
              rows={5}
            />
          </Field>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-sm leading-5 text-text-2">Liens</legend>
            {links.map((link, index) => (
              <div key={link.key} className="flex items-center gap-2">
                <Field className="flex-1">
                  <Input
                    type="url"
                    aria-label={`Lien ${index + 1}`}
                    placeholder="https://…"
                    value={link.url}
                    onChange={(event) => {
                      const url = event.currentTarget.value;
                      setLinks((list) => list.map((l) => (l.key === link.key ? { ...l, url } : l)));
                    }}
                    autoComplete="off"
                  />
                  <FieldError match="typeMismatch">
                    Une adresse complète, qui commence par https://
                  </FieldError>
                </Field>
                {links.length > 1 ? (
                  <Button
                    type="button"
                    aria-label={`Retirer le lien ${index + 1}`}
                    onClick={() => setLinks((list) => list.filter((l) => l.key !== link.key))}
                    className="row-action grid size-10 place-items-center p-0"
                  >
                    <XIcon size={16} aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            ))}
            {links.length < MAX_LINKS ? (
              <Button
                type="button"
                onClick={() => setLinks((list) => [...list, { key: crypto.randomUUID(), url: "" }])}
                className="row-action inline-flex items-center gap-2 self-start"
              >
                <PlusIcon size={16} aria-hidden="true" />
                Ajouter un lien
              </Button>
            ) : null}
          </fieldset>
        </form>
      </div>

      <section aria-labelledby="artist-tracks" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="artist-tracks" className="m-0 text-xl leading-7 font-medium">
            Morceaux
            {artist.trackTotal > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted tabular-nums">
                {artist.trackTotal}
              </span>
            ) : null}
          </h2>
          {artist.trackTotal > 0 ? (
            <Link
              to="/admin/bibliotheque"
              search={{ artiste: artist.id }}
              className="text-sm leading-5 text-text-2 underline underline-offset-4 hover:text-text"
            >
              Les gérer dans la bibliothèque
            </Link>
          ) : null}
        </div>
        {artist.tracks.length === 0 ? (
          <p className="m-0 text-sm leading-5 text-muted">
            Aucun morceau. Choisis cet artiste dans la fiche d'un morceau.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {artist.tracks.map((track) => (
              <li key={track.id}>
                <Link
                  to="/admin/bibliotheque/$id"
                  params={{ id: track.id }}
                  className="flex items-center gap-3 rounded-[10px] px-3 py-2 text-sm leading-5 text-text no-underline hover:bg-hover"
                >
                  <Artwork
                    image={track.cover}
                    kind="cover"
                    seed={track.id}
                    className="size-10 flex-none !rounded-md"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{track.title}</span>
                  <span
                    className={`flex-none ${
                      track.published
                        ? "text-text-2"
                        : track.hidden
                          ? "text-muted"
                          : "text-accent-text"
                    }`}
                  >
                    {track.published
                      ? "Visible"
                      : track.hidden
                        ? "Équipe seulement"
                        : "Fiche à remplir"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {artist.trackTotal > artist.tracks.length ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">
            Les {artist.tracks.length} premiers sur {artist.trackTotal}, par titre : la bibliothèque
            les montre tous.
          </p>
        ) : null}
      </section>
    </>
  );
}
