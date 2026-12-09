// Pictures found online: covers through MusicBrainz and the Cover Art Archive, artist photos
// through Wikidata (P18) and Wikimedia Commons. Nothing is copied until the admin chooses.
import type { ImageProposal } from "@ondify/shared";
import { getEnv } from "./env";

/** MusicBrainz and Wikimedia ask every client to name itself and give a way to reach it. */
export const USER_AGENT = `Ondify/1.0 ( ${getEnv().APP_URL} )`;

let queue: Promise<unknown> = Promise.resolve();
let nextAt = 0;

/**
 * One outside request per second, as MusicBrainz requires, in turn for the whole API.
 * shortcut: the pace is kept per API process; with several replicas, share it (database lock).
 */
async function politeJson(url: URL): Promise<unknown> {
  const turn = queue.then(async () => {
    const wait = nextAt - Date.now();
    if (wait > 0) await Bun.sleep(wait);
    nextAt = Date.now() + 1000;
  });
  queue = turn.catch(() => undefined);
  await turn;
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${url.host} answered ${response.status}`);
  return response.json();
}

/** A Lucene phrase: inside quotes, only the quote and the backslash need escaping. */
export const phrase = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;

type MusicBrainzRecordings = {
  recordings?: {
    "artist-credit"?: { name?: string }[];
    releases?: { date?: string; "release-group"?: { id?: string; title?: string } }[];
  }[];
};

/** One proposal per release group (an album and its reissues share one cover). */
export function coversFromRecordings(data: MusicBrainzRecordings, limit = 8): ImageProposal[] {
  const seen = new Set<string>();
  const proposals: ImageProposal[] = [];
  for (const recording of data.recordings ?? []) {
    const artist = (recording["artist-credit"] ?? []).map((credit) => credit.name).join(", ");
    for (const release of recording.releases ?? []) {
      const group = release["release-group"];
      if (!group?.id || seen.has(group.id)) continue;
      seen.add(group.id);
      const year = release.date?.slice(0, 4);
      const art = `https://coverartarchive.org/release-group/${group.id}`;
      proposals.push({
        thumbUrl: `${art}/front-250`,
        fullUrl: `${art}/front-500`,
        label: [group.title, artist, year].filter(Boolean).join(" · "),
        sourceUrl: `https://musicbrainz.org/release-group/${group.id}`,
        author: null,
        license: null,
      });
      if (proposals.length === limit) return proposals;
    }
  }
  return proposals;
}

/** Covers of the releases holding a recording with this title (and this artist, when known). */
export async function searchCovers(title: string, artist: string | null): Promise<ImageProposal[]> {
  const query = [`recording:${phrase(title)}`, artist ? `artist:${phrase(artist)}` : null]
    .filter(Boolean)
    .join(" AND ");
  const url = new URL("https://musicbrainz.org/ws/2/recording");
  url.search = new URLSearchParams({ query, fmt: "json", limit: "15" }).toString();
  return coversFromRecordings((await politeJson(url)) as MusicBrainzRecordings);
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#039;": "'",
  "&#39;": "'",
  "&nbsp;": " ",
};

/** Commons gives the author as HTML (often a link to their page): keep the words only. */
export const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&[#\w]+;/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ")
    .trim();

type WikidataSearch = { search?: { id?: string; label?: string; description?: string }[] };
type WikidataEntities = {
  entities?: Record<
    string,
    { claims?: { P18?: { mainsnak?: { datavalue?: { value?: unknown } } }[] } }
  >;
};
type CommonsInfo = {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: {
          thumburl?: string;
          descriptionurl?: string;
          extmetadata?: Record<string, { value?: string } | undefined>;
        }[];
      }
    >;
  };
};

/** The P18 picture of each person found, as a Commons file title ("File:…"). */
export function picturesOf(entities: WikidataEntities): Map<string, string> {
  const pictures = new Map<string, string>();
  for (const [id, entity] of Object.entries(entities.entities ?? {})) {
    const file = entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
    if (typeof file === "string") pictures.set(id, `File:${file.replace(/_/g, " ")}`);
  }
  return pictures;
}

/** Proposals in the order Wikidata ranked the people, with Commons' author and licence. */
export function photosFrom(
  people: WikidataSearch,
  pictures: Map<string, string>,
  commons: CommonsInfo,
): ImageProposal[] {
  const files = new Map(
    Object.values(commons.query?.pages ?? {}).map((page) => [page.title, page.imageinfo?.[0]]),
  );
  const proposals: ImageProposal[] = [];
  for (const person of people.search ?? []) {
    const title = person.id ? pictures.get(person.id) : undefined;
    const info = title ? files.get(title) : undefined;
    if (!info?.thumburl || !info.descriptionurl) continue;
    const meta = info.extmetadata ?? {};
    const author = meta.Artist?.value ? plainText(meta.Artist.value) : null;
    proposals.push({
      thumbUrl: info.thumburl,
      fullUrl: info.thumburl,
      label: [person.label, person.description].filter(Boolean).join(" · "),
      sourceUrl: info.descriptionurl,
      author: author || null,
      license: meta.LicenseShortName?.value ? plainText(meta.LicenseShortName.value) : null,
    });
  }
  return proposals;
}

/** Photos of the people Wikidata knows by this name. Three requests, one second apart. */
export async function searchArtistPhotos(name: string): Promise<ImageProposal[]> {
  const search = new URL("https://www.wikidata.org/w/api.php");
  search.search = new URLSearchParams({
    action: "wbsearchentities",
    search: name,
    language: "fr",
    uselang: "fr",
    type: "item",
    limit: "7",
    format: "json",
  }).toString();
  const people = (await politeJson(search)) as WikidataSearch;
  const ids = (people.search ?? []).map((person) => person.id).filter(Boolean);
  if (ids.length === 0) return [];

  const claims = new URL("https://www.wikidata.org/w/api.php");
  claims.search = new URLSearchParams({
    action: "wbgetentities",
    ids: ids.join("|"),
    props: "claims",
    format: "json",
  }).toString();
  const pictures = picturesOf((await politeJson(claims)) as WikidataEntities);
  if (pictures.size === 0) return [];

  const info = new URL("https://commons.wikimedia.org/w/api.php");
  info.search = new URLSearchParams({
    action: "query",
    titles: [...new Set(pictures.values())].join("|"),
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "800",
    format: "json",
  }).toString();
  return photosFrom(people, pictures, (await politeJson(info)) as CommonsInfo);
}
