// The phone app's data: the Ondify API, reached with the session token the app keeps.
// Every answer is flattened into the view's shapes: no null, "" or -1 when a value is missing.
import type { Answer, Result, Sources, Storage, Store } from './app.contract.d.ts';

// Every build talks to the production server; API_BASE_URL in .env.local only to try an API route
// before it is deployed (docs/mobile.md).
const API = import.meta.env.API_BASE_URL ?? 'https://ondify.obaxel.com';
const SESSION = 'session';
const OFFLINE_DIR = 'app:/data/offline';
const INDEX = `${OFFLINE_DIR}/index.json`;
const PLAYER_DIR = 'app:/data/player';
const LAST_PLAY = `${PLAYER_DIR}/last.json`;
const NEWS_DIR = 'app:/data/news';
const NEWS_SINCE = `${NEWS_DIR}/since.txt`;

export const grants = `net.fetch ${API}
secret.keep session
fs.read app:/data/offline
fs.write app:/data/offline
fs.read app:/data/player
fs.write app:/data/player
fs.read app:/data/news
fs.write app:/data/news
device.notifications purpose.notifications
device.periodic-background-sync`;

const FALLBACK = 'Une erreur est survenue. Réessaie dans un instant.';
const NO_SERVER = 'Le serveur ne répond pas. Vérifie ta connexion puis réessaie.';
const SIGN_IN_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "L'e-mail ou le mot de passe ne correspond pas.",
  BANNED_USER: "Ton accès a été retiré. Demande à la personne qui gère l'appli.",
};

// The brand's deep tones, as packages/shared/src/collection.ts lists them.
const TONES = ['#24434e', '#a04e33', '#7a5c3c', '#4b3b5c', '#3e5a48', '#2f4a6b', '#6b3a3a', '#5a5048'];
/** Same hash as the web's toneFor, so a playlist keeps its colour on both. */
export function toneFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return TONES[hash % TONES.length] ?? TONES[0]!;
}

// --- New tracks and categories, told by a notification (the periodic wake's `news`) ---
/** GET /api/news, as packages/shared/src/listen.ts types it. */
type NewsPage = {
  until: string;
  tracks: { id: string; title: string; subtitle: string }[];
  trackCount: number;
  categories: { id: string; name: string }[];
};
const noPost = { title: '', body: '', path: '' };
/** "A", "A et B", "A, B et C", "A, B, C et 4 autres". */
function names(list: string[], total: number) {
  const shown = list.slice(0, 3);
  const rest = total - shown.length;
  if (rest > 0) return `${shown.join(', ')} et ${rest} ${rest === 1 ? 'autre' : 'autres'}`;
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} et ${shown.at(-1)}`;
}
/** The two notifications a look posts, one for the tracks and one for the categories; an empty title posts none. */
export function newsPosts(page: NewsPage) {
  const [track] = page.tracks;
  const [category] = page.categories;
  const many = page.categories.length;
  return {
    tracks: !track
      ? noPost
      : page.trackCount === 1
        ? { title: 'Nouveau morceau', body: `${track.title} · ${track.subtitle}`, path: '/' }
        : { title: `${page.trackCount} nouveaux morceaux`, body: names(page.tracks.map((t) => t.title), page.trackCount), path: '/' },
    categories: !category
      ? noPost
      : many === 1
        ? { title: 'Nouvelle catégorie', body: category.name, path: `/c/category/${category.id}` }
        : { title: `${many} nouvelles catégories`, body: names(page.categories.map((c) => c.name), many), path: '/' },
  };
}

const trackCount = (n: number) => (n === 0 ? 'Aucun morceau' : n === 1 ? '1 morceau' : `${n} morceaux`);

// --- The API's own types, only the fields the app reads ---
type Img = { url: string } | null;
type ApiTrack = {
  id: string;
  title: string;
  artist: { id: string; name: string } | null;
  cover: Img;
  durationMs: number;
  isAi: boolean;
};
type CoverRef = { id: string; cover: Img };
type ApiPlaylist = {
  id: string;
  name: string;
  trackCount: number;
  covers: CoverRef[];
  owner: string | null;
  cover: Img;
  tone: string | null;
};
type ApiCategory = { id: string; name: string; isAi: boolean; trackCount: number; cover: Img; covers?: CoverRef[] };
type ApiArtist = { id: string; name: string; photo: Img; trackCount: number };
type ApiGenre = { id: string; name: string; trackCount: number; cover: CoverRef };

type Track = Result<'collection'>['tracks'][number];
type Tile = Result<'shelf'>['items'][number];

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(store: Store, path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = store.get(SESSION);
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${API}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new ApiError(0, NO_SERVER);
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return data as T;
  const message =
    data && typeof data === 'object' && 'message' in data && typeof data.message === 'string' ? data.message : FALLBACK;
  throw new ApiError(response.status, message);
}

/** A write's reply: ok, or the sentence to show. */
async function write(store: Store, path: string, method: string, body?: unknown) {
  try {
    await call(store, path, method, body);
    return { ok: true, error: '' };
  } catch (e) {
    return { ok: false, error: e instanceof ApiError ? e.message : FALLBACK };
  }
}

const url = (img: Img) => img?.url ?? '';
const distinct = (refs: CoverRef[]) => [...new Set(refs.map((r) => url(r.cover)).filter(Boolean))];

export const track = (t: ApiTrack): Track => ({
  id: t.id,
  title: t.title,
  subtitle: t.artist?.name ?? (t.isAi ? 'Généré par IA' : 'Artiste inconnu'),
  artistId: t.artist?.id ?? '',
  art: url(t.cover),
  tone: toneFor(t.id),
  durationMs: t.durationMs,
});

/** The web's CategoryCover: the chosen picture, else four distinct covers, else the latest one. */
function look(own: Img, refs: CoverRef[], tone: string | null) {
  if (own) return { art: url(own), mosaic: [] as string[] };
  if (tone) return { art: '', mosaic: [] as string[] };
  const covers = distinct(refs);
  return covers.length >= 4 ? { art: '', mosaic: covers.slice(0, 4) } : { art: covers[0] ?? '', mosaic: [] as string[] };
}

export const playlistTile = (p: ApiPlaylist): Tile => ({
  id: p.id,
  kind: 'playlist',
  name: p.name,
  detail: `Playlist · ${p.owner ?? trackCount(p.trackCount)}`,
  ...look(p.cover, p.covers, p.tone),
  tone: p.tone ?? toneFor(p.id),
  round: false,
});

const categoryTile = (c: ApiCategory): Tile => ({
  id: c.id,
  kind: 'category',
  name: c.isAi ? 'Catégorie IA' : c.name,
  detail: `Catégorie · ${trackCount(c.trackCount)}`,
  ...look(c.cover, c.covers ?? [], null),
  tone: toneFor(c.id),
  round: false,
});

const artistTile = (a: ApiArtist): Tile => ({
  id: a.id,
  kind: 'artist',
  name: a.name,
  detail: `Artiste · ${trackCount(a.trackCount)}`,
  art: url(a.photo),
  mosaic: [],
  tone: toneFor(a.id),
  round: true,
});

const genreTile = (g: ApiGenre): Tile => ({
  id: g.id,
  kind: 'genre',
  name: g.name,
  detail: trackCount(g.trackCount),
  art: url(g.cover.cover),
  mosaic: [],
  tone: toneFor(g.id),
  round: false,
});

const likedTile = (count: number): Tile => ({
  id: 'liked',
  kind: 'liked',
  name: 'Titres likés',
  detail: `Playlist · ${trackCount(count)}`,
  art: '',
  mosaic: [],
  tone: '#8a4a32',
  round: false,
});

// --- Offline: audio and cover files in app:/data/offline, listed in index.json ---
type Kept = { track: Track; bytes: number; user: string };

async function readIndex(storage: Storage): Promise<Kept[]> {
  try {
    return JSON.parse(new TextDecoder().decode(await storage.fs.readFile(INDEX))) as Kept[];
  } catch {
    return [];
  }
}
const saveIndex = (storage: Storage, kept: Kept[]) =>
  storage.fs.atomicWriteFile(INDEX, new TextEncoder().encode(JSON.stringify(kept)));

async function clearOffline(storage: Storage) {
  await storage.fs.rm(OFFLINE_DIR).catch(() => undefined);
}

const sources: Sources = {
  me: async (_args, store) => {
    const none = { signedIn: false, id: '', name: '', email: '', role: '', api: API, ticket: '' };
    if (!store.get(SESSION)) return none;
    const session = await call<{ user: { id: string; name: string; email: string; role: string } } | null>(
      store,
      '/auth/get-session',
    ).catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    });
    if (!session?.user) return none;
    const { ticket } = await call<{ ticket: string }>(store, '/media-ticket');
    const u = session.user;
    return { signedIn: true, id: u.id, name: u.name, email: u.email, role: u.role ?? '', api: API, ticket };
  },

  signIn: async ([email, password], store) => {
    const response = await fetch(`${API}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    }).catch(() => null);
    if (!response) return { ok: false, error: NO_SERVER };
    if (response.status === 429) return { ok: false, error: "Trop d'essais. Attends une minute avant de réessayer." };
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { code?: string } | null;
      return { ok: false, error: SIGN_IN_ERRORS[data?.code ?? ''] ?? FALLBACK };
    }
    const token = response.headers.get('set-auth-token');
    if (!token) return { ok: false, error: FALLBACK };
    store.set(SESSION, token);
    return { ok: true, error: '' };
  },

  signOut: async (_args, store, storage) => {
    await call(store, '/auth/sign-out', 'POST', {}).catch(() => undefined);
    store.forget(SESSION);
    await clearOffline(storage);
    await storage.fs.rm(PLAYER_DIR).catch(() => undefined);
    await storage.fs.rm(NEWS_DIR).catch(() => undefined);
    return { ok: true, error: '' };
  },

  /** What arrived since the last look, as notifications to post. The first look on a phone only notes the time,
   * so signing in does not announce the whole library. */
  news: async (_args, store, storage) => {
    if (!store.get(SESSION)) return { tracks: noPost, categories: noPost };
    const since = await storage.fs
      .readFile(NEWS_SINCE)
      .then((b) => new TextDecoder().decode(b))
      .catch(() => '');
    const page = await call<NewsPage>(store, `/news${since ? `?since=${encodeURIComponent(since)}` : ''}`);
    await storage.fs.mkdir(NEWS_DIR);
    await storage.fs.atomicWriteFile(NEWS_SINCE, new TextEncoder().encode(page.until));
    return newsPosts(page);
  },

  shelf: async (_args, store) => {
    const s = await call<{
      playlists: ApiPlaylist[];
      categories: ApiCategory[];
      artists: ApiArtist[];
      likedCount: number;
    }>(store, '/shelf');
    return {
      items: [
        likedTile(s.likedCount),
        ...s.playlists.map(playlistTile),
        ...s.categories.map(categoryTile),
        ...s.artists.map(artistTile),
      ],
    };
  },

  home: async (_args, store) => {
    const h = await call<{
      recent: ApiTrack[];
      picks: { id: string; name: string; tracks: ApiTrack[] } | null;
      ai: { id: string; trackCount: number; tracks: ApiTrack[] } | null;
      categories: ApiCategory[];
      genres: ApiGenre[];
      artists: ApiArtist[];
      shared: ApiPlaylist[];
    }>(store, '/home');
    return {
      recent: h.recent.map(track),
      picksId: h.picks?.id ?? '',
      picksName: h.picks?.name ?? '',
      picksTracks: (h.picks?.tracks ?? []).map(track),
      aiId: h.ai?.id ?? '',
      aiCount: h.ai?.trackCount ?? 0,
      aiTracks: (h.ai?.tracks ?? []).map(track),
      categories: h.categories.map(categoryTile),
      genres: h.genres.map(genreTile),
      artists: h.artists.map(artistTile),
      shared: h.shared.map(playlistTile),
    };
  },

  explore: async (_args, store) => {
    const e = await call<{
      genres: ApiGenre[];
      categories: ApiCategory[];
      artists: ApiArtist[];
      totals: { genres: number; categories: number; artists: number };
    }>(store, '/explore');
    return {
      genres: e.genres.map(genreTile),
      categories: e.categories.map(categoryTile),
      artists: e.artists.map(artistTile),
      genreTotal: e.totals.genres,
      categoryTotal: e.totals.categories,
      artistTotal: e.totals.artists,
    };
  },

  search: async ([q], store) => {
    const empty = { bestKind: '', bestArtist: [], bestTrack: [], tracks: [], artists: [], categories: [], genres: [] };
    if (q.trim() === '') return empty;
    const s = await call<{
      best: { artist: ApiArtist } | { track: ApiTrack } | null;
      tracks: ApiTrack[];
      artists: ApiArtist[];
      categories: ApiCategory[];
      genres: ApiGenre[];
    }>(store, `/search?q=${encodeURIComponent(q.trim())}`);
    const best = s.best;
    return {
      bestKind: best === null ? '' : 'artist' in best ? 'artist' : 'track',
      bestArtist: best && 'artist' in best ? [artistTile(best.artist)] : [],
      bestTrack: best && 'track' in best ? [track(best.track)] : [],
      tracks: s.tracks.map(track),
      artists: s.artists.map(artistTile),
      categories: s.categories.map(categoryTile),
      genres: s.genres.map(genreTile),
    };
  },

  /** A paged list: playlists, categories, artists or genres. */
  browse: async ([kind, q, page], store) => {
    const query = `?page=${page}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`;
    if (kind === 'genres') {
      const r = await call<{ rows: ApiGenre[]; total: number; pageSize: number }>(store, `/genres${query}`);
      return { rows: r.rows.map(genreTile), total: r.total, pageSize: r.pageSize };
    }
    const r = await call<{
      rows: (({ kind: 'playlist' } & ApiPlaylist) | ({ kind: 'category' } & ApiCategory) | ({ kind: 'artist' } & ApiArtist))[];
      total: number;
      pageSize: number;
    }>(store, `/library/${kind}${query}`);
    const rows = r.rows.map((row) =>
      row.kind === 'playlist' ? playlistTile(row) : row.kind === 'category' ? categoryTile(row) : artistTile(row),
    );
    if (kind === 'playlists' && page === 1 && q.trim() === '') {
      const likes = await call<string[]>(store, '/likes/ids');
      rows.unshift(likedTile(likes.length));
    }
    return { rows, total: r.total, pageSize: r.pageSize };
  },

  /** A page of tracks: a playlist, a category, a genre, an artist or the liked tracks. */
  collection: async ([kind, id], store) => {
    const base = {
      kind,
      id,
      label: '',
      name: '',
      detail: '',
      bio: '',
      links: [] as string[],
      art: '',
      mosaic: [] as string[],
      tone: toneFor(id),
      chosenTone: '',
      round: false,
      mine: false,
      shared: false,
      saved: false,
      gone: false,
      tracks: [] as Track[],
    };
    try {
      if (kind === 'liked') {
        const tracks = await call<ApiTrack[]>(store, '/likes');
        return { ...base, label: 'Playlist', name: 'Titres likés', detail: trackCount(tracks.length), tone: '#8a4a32', tracks: tracks.map(track) };
      }
      if (kind === 'playlist') {
        const p = await call<{
          playlist: { id: string; name: string; trackCount: number; owner: string | null; shared: boolean; saved: boolean; cover: Img; tone: string | null };
          tracks: ApiTrack[];
        }>(store, `/playlists/${id}`);
        const pl = p.playlist;
        const refs = p.tracks.map((t) => ({ id: t.id, cover: t.cover }));
        const mine = pl.owner === null;
        return {
          ...base,
          label: mine ? 'Playlist' : 'Playlist partagée',
          name: pl.name,
          detail: mine ? trackCount(pl.trackCount) : `${pl.owner} · ${trackCount(pl.trackCount)}`,
          ...look(pl.cover, refs, pl.tone),
          tone: pl.tone ?? toneFor(pl.id),
          chosenTone: pl.tone ?? '',
          mine,
          shared: pl.shared,
          saved: pl.saved,
          tracks: p.tracks.map(track),
        };
      }
      if (kind === 'category') {
        const c = await call<{ category: ApiCategory; tracks: ApiTrack[] }>(store, `/categories/${id}`);
        const refs = c.tracks.map((t) => ({ id: t.id, cover: t.cover }));
        return {
          ...base,
          label: c.category.isAi ? 'Catégorie IA' : 'Catégorie',
          name: c.category.name,
          detail: trackCount(c.category.trackCount),
          ...look(c.category.cover, refs, null),
          tracks: c.tracks.map(track),
        };
      }
      if (kind === 'genre') {
        const g = await call<{ genre: { name: string; trackCount: number; cover: Img }; tracks: ApiTrack[] }>(store, `/genres/${id}`);
        const refs = g.tracks.map((t) => ({ id: t.id, cover: t.cover }));
        return { ...base, label: 'Genre', name: g.genre.name, detail: trackCount(g.genre.trackCount), ...look(g.genre.cover, refs, null), tracks: g.tracks.map(track) };
      }
      const a = await call<{ artist: { name: string; bio: string; links: string[]; photo: Img }; tracks: ApiTrack[] }>(store, `/artists/${id}`);
      return {
        ...base,
        label: 'Artiste',
        name: a.artist.name,
        detail: trackCount(a.tracks.length),
        bio: a.artist.bio,
        links: a.artist.links.map((link) => {
          try {
            return new URL(link).hostname.replace(/^www\./, '');
          } catch {
            return link;
          }
        }),
        art: url(a.artist.photo),
        round: true,
        tracks: a.tracks.map(track),
      };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return { ...base, gone: true };
      throw e;
    }
  },

  likeIds: (_args, store) => call<string[]>(store, '/likes/ids'),
  setLike: ([id, on], store) => write(store, `/likes/${id}`, on ? 'PUT' : 'DELETE'),

  playlists: async (_args, store) => {
    const rows = await call<ApiPlaylist[]>(store, '/playlists');
    return rows.filter((p) => p.owner === null).map((p) => ({ id: p.id, name: p.name, holds: false }));
  },
  holding: ([trackId], store) =>
    trackId === '' ? Promise.resolve([]) : call<{ id: string; name: string; holds: boolean }[]>(store, `/playlists/holding/${trackId}`),

  createPlaylist: async ([name, trackIds], store) => {
    try {
      const made = await call<{ id: string }>(store, '/playlists', 'POST', trackIds.length ? { name: name.trim(), trackIds } : { name: name.trim() });
      return { ok: true, error: '', id: made.id };
    } catch (e) {
      return { ok: false, error: e instanceof ApiError ? e.message : FALLBACK, id: '' };
    }
  },
  renamePlaylist: ([id, name], store) => write(store, `/playlists/${id}`, 'PATCH', { name: name.trim() }),
  deletePlaylist: ([id], store) => write(store, `/playlists/${id}`, 'DELETE'),
  sharePlaylist: ([id, shared], store) => write(store, `/playlists/${id}/share`, 'PUT', { shared }),
  savePlaylist: ([id, on], store) => write(store, `/playlists/${id}/save`, on ? 'PUT' : 'DELETE'),
  setTone: ([id, tone], store) => write(store, `/playlists/${id}/cover`, 'PUT', { tone: tone === '' ? null : tone }),
  addTracks: async ([id, trackIds], store) => {
    try {
      const r = await call<{ added: number; name: string }>(store, `/playlists/${id}/tracks`, 'POST', { trackIds });
      return { ok: true, error: '', added: r.added, name: r.name };
    } catch (e) {
      return { ok: false, error: e instanceof ApiError ? e.message : FALLBACK, added: 0, name: '' };
    }
  },
  removeTracks: ([id, trackIds], store) => write(store, `/playlists/${id}/tracks`, 'DELETE', { trackIds }),
  moveTrack: ([id, trackId, direction], store) => write(store, `/playlists/${id}/tracks/${trackId}/move`, 'POST', { direction }),

  lyrics: async ([id], store) => {
    if (id === '') return { lines: [], timed: false };
    const r = await call<{ lines: { timeMs: number | null; text: string }[] }>(store, `/tracks/${id}/lyrics`);
    const lines = r.lines.map((l) => ({ timeMs: l.timeMs ?? -1, text: l.text }));
    return { lines, timed: lines.length > 0 && lines.every((l) => l.timeMs >= 0) };
  },

  /** A new order for the queue: the current track first, the rest shuffled from the seed. */
  shuffle: ([tracks, first, seed]) => {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const head = tracks.filter((t) => t.id === first);
    const rest = tracks
      .filter((t) => t.id !== first)
      .map((t) => [next(), t] as const)
      .sort((p, q) => p[0] - q[0])
      .map(([, t]) => t);
    return { tracks: [...head, ...rest] };
  },

  /** Whether the server answers: Android gives the app no network state, so the app asks. */
  reach: async () => {
    try {
      const res = await fetch(`${API}/api/health`, { exactTimeout: 5000 });
      return { ok: res.ok, error: '' };
    } catch {
      return { ok: false, error: '' };
    }
  },

  offline: async ([user], _store, storage) => {
    const kept = (await readIndex(storage)).filter((k) => k.user === user);
    return { tracks: kept.map((k) => k.track), bytes: kept.reduce((n, k) => n + k.bytes, 0) };
  },

  /** Keeps tracks' audio and covers on the phone, one after another. The URLs carry the media ticket. */
  download: async ([user, tracks, api, ticket], _store, storage) => {
    try {
      let kept = await readIndex(storage);
      if (kept.some((k) => k.user !== user)) {
        await clearOffline(storage);
        kept = [];
      }
      await storage.fs.mkdir(OFFLINE_DIR);
      for (const t of tracks) {
        if (kept.some((k) => k.track.id === t.id)) continue;
        const audio = `${OFFLINE_DIR}/${t.id}.audio`;
        const res = await fetch(`${api}/api/tracks/${t.id}/audio?ticket=${ticket}`, { exactBodyTo: audio });
        if (!res.ok) return { ok: false, error: res.status === 404 ? 'Certains morceaux ne sont plus disponibles.' : FALLBACK };
        let art = '';
        if (t.art !== '') {
          const cover = `${OFFLINE_DIR}/${t.id}.cover`;
          const c = await fetch(`${api}${t.art}?ticket=${ticket}`, { exactBodyTo: cover }).catch(() => null);
          if (c?.ok) art = cover;
        }
        const bytes = (await storage.fs.stat(audio)).size;
        kept = [...kept, { user, bytes, track: { ...t, art } }];
        await saveIndex(storage, kept);
      }
      return { ok: true, error: '' };
    } catch (e) {
      const full = e instanceof Error && /ENOSPC|space/i.test(e.message);
      return {
        ok: false,
        error: full
          ? 'Plus de place sur cet appareil : retire des morceaux pour en garder d’autres.'
          : 'Le téléchargement s’est interrompu. Relance-le.',
      };
    }
  },

  /** The queue that was playing when the app went away, for this account only; an unreadable file is none. */
  lastPlay: async ([user], _store, storage) => {
    const none = { user, queue: [], unshuffled: [], qi: 0, at: 0, shuffle: false, repeat: 'off', source: '', sourceKind: '', sourceId: '' };
    try {
      const last = JSON.parse(new TextDecoder().decode(await storage.fs.readFile(LAST_PLAY))) as Partial<typeof none>;
      return last.user === user && Array.isArray(last.queue) ? { ...none, ...last } : none;
    } catch {
      return none;
    }
  },

  keepPlay: async ([user, queue, unshuffled, qi, at, shuffle, repeat, source, sourceKind, sourceId], _store, storage) => {
    await storage.fs.mkdir(PLAYER_DIR);
    const last = { user, queue, unshuffled, qi, at, shuffle, repeat, source, sourceKind, sourceId };
    await storage.fs.atomicWriteFile(LAST_PLAY, new TextEncoder().encode(JSON.stringify(last)));
    return { ok: true, error: '' };
  },

  removeDownload: async ([id], _store, storage) => {
    const kept = await readIndex(storage);
    await storage.fs.rm(`${OFFLINE_DIR}/${id}.audio`).catch(() => undefined);
    await storage.fs.rm(`${OFFLINE_DIR}/${id}.cover`).catch(() => undefined);
    await saveIndex(storage, kept.filter((k) => k.track.id !== id));
    return { ok: true, error: '' };
  },
};

export const answer: Answer = (source, args, store, storage, native) => sources[source](args, store, storage, native);
