# Ondify · architecture

Monorepo Bun. `apps/` contient ce qui tourne, `packages/` ce qui se partage. Une seule application web porte l'écoute et l'espace admin (`/admin`, visible des admins seulement).

## Apps

| Nom | Rôle | Framework | Port local | Conteneur | Domaine |
|---|---|---|---|---|---|
| `web` | Écoute (accueil, recherche, genres, lecteur, hors ligne), connexion, invitation, espace admin, outils WebMCP | TanStack Start, UI SDK, Phosphor | 3190 | oui | à choisir (`ondify.app` était libre le 2026-12-08) |
| `api` | Comptes (Better Auth), fiches, import, lecture des fichiers et des images, invitations, quota, file de tâches, recherche d'images (MusicBrainz, Wikidata et Commons) | Elysia sous Bun | 3191 | oui | aucun : relayée par `web` sur `/api` |
| `worker` | Conversion WAV/FLAC → AAC 256 kbit/s, extraction des pochettes et des métadonnées, téléchargement des liens par Reclip, calage des paroles confié à `align` | Bun + ffmpeg | aucun | oui | aucun |
| `align` | Calage automatique des paroles connues sur le morceau | Python, faster-whisper (MIT), FastAPI | aucun (8000 dans le conteneur) | oui | aucun : appelé par le worker seulement |

Plus tard : l'app mobile (phase mobile, hors MVP).

## Paquets

| Paquet | Ce qu'il partage |
|---|---|
| `packages/shared` | Schémas Zod (morceau, artiste, catégorie, invitation, tâche), rôles et droits, formats des paroles (LRC). Ils servent aussi d'`inputSchema` aux outils WebMCP |
| `packages/db` | Schéma Prisma 7 et client : comptes Better Auth, morceaux, artistes, catégories, images, paroles, invitations, réglages (quota, stockage), tâches |

## Services

| Service | Image | Port local | En production |
|---|---|---|---|
| PostgreSQL | `postgres:17-alpine` | 5452 | Conteneur interne, volume nommé, sans port publié |
| RustFS (S3) | `rustfs/rustfs` (1.0.5 en local, 1.0.7 en production) | API 9019, console 9119 | Conteneur sur le disque du serveur, API et console sur `127.0.0.1` seulement (rclone, tunnel SSH) ; quota du bucket réglé à la main dans la console |
| Sauvegardes | `ondify-backup` (`postgres:17-alpine`, rclone, age ; `deploy/backup.Dockerfile`) | aucun (production seulement) | Conteneur interne : sauvegarde de la base toutes les heures, test de restauration et copie du bucket chaque jour ; copie chiffrée (age) et relue sur un bucket R2 à part une fois `ONDIFY_BACKUP_*` réglés. Test : `bash deploy/backup/test.sh` |

Pas de Mailpit : l'appli n'envoie pas d'e-mail.

## Domaines

- Un seul domaine public, à choisir. Le conteneur `web` est publié derrière le proxy TLS du serveur.
- `/api/*` est relayé par `web` vers `api` en interne : pas de CORS, cookies propriétaires.
- Pas de `api.<domaine>` au MVP. Il viendra avec l'app mobile, seul client externe prévu.
- RustFS et PostgreSQL n'ont aucun domaine.

## Flux

```
navigateur ──► web (TanStack Start) ──/api──► api (Elysia) ──► PostgreSQL
                    │                            │   │  ▲
                    │ service worker             │   │  │ tâches (table jobs, FOR UPDATE SKIP LOCKED)
                    │ (Cache Storage, hors ligne)│   │  │
                    │                            │   ▼  │
                    │                            │ RustFS (S3) ◄── worker (Bun + ffmpeg) ──► align (faster-whisper)
                    │                            │
                    │                            └─► MusicBrainz / Cover Art Archive,
                    │                                Wikidata / Commons (1 requête/s, User-Agent)
                    └─ WebMCP (document.modelContext) : outils admin ──/api──► mêmes routes que l'interface
```

- **Import :** le fichier est envoyé en flux à `POST /api/admin/imports`. L'API réserve la place sous un verrou (quota), enregistre l'original temporaire dans RustFS en calculant son empreinte SHA-256 (doublons), puis crée une tâche. Le worker la reprend : conversion en AAC 256 kbit/s sauf pour MP3 et AAC, gardés tels quels, tags, pochette intégrée, durée. Il écrit le fichier final et supprime l'original.
- **Import par lien :** `POST /api/admin/imports/link` fait lire le lien par Reclip, l'outil de téléchargement du propriétaire (`RECLIP_URL`, `RECLIP_API_KEY` ; vides, le champ n'apparaît pas), et crée un morceau `DOWNLOADING` et une tâche `fetch-link` par titre. Le worker demande le fichier en M4A (Spotify, Deezer et Apple Music passent par la meilleure correspondance YouTube, avec les étiquettes et la pochette de la plateforme), suit la progression, réserve la place sous le même verrou que les envois, copie le fichier comme un import, puis la conversion habituelle reprend. À la fin, l'artiste du fichier est retrouvé ou créé (photo Deezer d'un homonyme exact), la licence passe à « Tous droits réservés » et le morceau est publié. Le travail est ensuite effacé chez Reclip. Le worker a deux files dans le même processus : les téléchargements, et la conversion avec le calage des paroles ; quand la plateforme demande d'attendre (`bot_check`, `rate_limited`), la file des liens se met en pause, 1 min puis le double à chaque nouvelle demande, 16 min au plus (`apps/worker/src/pause.ts`). La pause est aussi inscrite dans la file : les tâches `fetch-link` en attente sont repoussées à sa fin (elle survit à un redémarrage) et leurs morceaux disent pourquoi, la liste d'import ajoute l'heure de reprise à l'heure du navigateur ; un téléchargement qui passe efface ces mots. Un essai refusé par la plateforme ne compte pas dans les cinq essais d'une tâche : elle n'abandonne qu'après un jour de blocage. `bot_check` est le « confirm you're not a bot » de YouTube, où Reclip va chercher le son d'un lien Spotify ; il se règle chez Reclip, avec `RECLIP_COOKIES`. Un lien de playlist ou d'album crée aussi, dans la même transaction, une catégorie de la bibliothèque (`Category.sourceUrl` : le lien sans ses paramètres de partage) ; une catégorie du même nom est complétée au lieu d'être doublée ; la pochette d'une playlist Spotify ou Deezer est copiée ensuite, sans bloquer la réponse (`apps/api/src/link-list.ts`). Le balai d'Admin · Importer (`DELETE /api/admin/imports/failed`) efface tous les imports échoués.
- **Doublons :** un fichier identique (même empreinte SHA-256) n'entre jamais deux fois, envoyé ou téléchargé ; un lien déjà importé d'une liste est sauté. Le même enregistrement venu par un autre chemin (même titre, un artiste crédité en commun, durée à 2 s près, `sameRecording` dans `packages/shared`) s'arrête aussi avant la conversion (`apps/worker/src/twins.ts`), quand l'un des deux vient d'un lien : deux fichiers envoyés à la main ne sont doublons que s'ils sont identiques, car deux prises d'un morceau IA portent souvent le même titre. L'import arrêté dit « Déjà dans la bibliothèque : … », et les catégories collées avec lui reçoivent le morceau déjà là.
- **Écoute :** les pages d'écoute lisent l'API par des fonctions serveur (`/shelf`, `/home`, `/search`, `/categories/:id`, `/genres/:id`, `/artists/:id`), réservées aux comptes connectés et limitées aux morceaux publiés. `GET /api/tracks/:id/audio` sert aux auditeurs les morceaux publiés, et aux admins tout morceau prêt, pour l'écouter depuis sa fiche avant de le publier ; il lit RustFS par plages (`Range`, réponses 206 et 416) ; le relais `/api` transmet `Range`, `Content-Range` et la réponse en flux. Les URL signées directes vers RustFS sont écartées, car elles exigeraient d'exposer RustFS.
- **Lecteur :** un seul élément audio pour toute l'appli, hors de React, piloté par un petit store (`features/player`) que les composants lisent avec `useSyncExternalStore`. La file d'attente est une logique pure, testée à part. La reprise (file, position, volume) est gardée dans `localStorage`, par compte. Media Session relaie les commandes du système.
- **Paroles :** stockées en LRC dans la fiche du morceau, avec les lignes à vérifier et l'état du calage automatique. L'admin les colle et les cale sur `/admin/bibliotheque/:id/paroles` : en écoutant (un appui par ligne), ligne par ligne, ou automatiquement. `POST /api/admin/tracks/:id/lyrics/align` crée une tâche `align-lyrics` ; le worker envoie l'audio et les lignes au service `align`, qui transcrit avec faster-whisper (modèle small, int8, sur le processeur, une chanson à la fois) et rapproche les mots entendus des lignes connues. Le worker n'écrit le résultat que si les paroles n'ont pas changé entre-temps. Le modèle se télécharge depuis Hugging Face au premier calage, dans un volume. `GET /api/tracks/:id/lyrics` sert les lignes au lecteur, qui suit la ligne en cours quand toutes sont calées.
- **Immersion (à l'essai) :** `features/immersion`, isolé pour être retiré d'un coup. Une scène WebGL (un shader, sans dépendance) prend trois couleurs de la pochette ; le son est analysé sur une copie du flux de l'élément audio (`captureStream`, un `AnalyserNode`), jamais sur la lecture elle-même. Sans cette copie (Safari, Firefox), la scène respire seule.
- **Hors ligne :** `public/sw.js`, écrit à la main et enregistré seulement dans l'appli construite. Le cache `ondify-shell` garde la page Hors ligne et ses fichiers ; le cache `ondify-downloads` garde l'audio, la pochette et les paroles de chaque morceau téléchargé. La liste est dans `localStorage` (`features/offline`), par compte, effacée à la déconnexion. Sans réseau, une navigation renvoie vers `/hors-ligne` ; une requête audio par plage est découpée en 206 à partir du fichier gardé ; les paroles passent par le réseau d'abord. Un téléchargement interrompu reprend au retour du réseau.
- **Images :** l'API cherche des propositions à la demande de l'admin : Deezer d'abord (API publique sans clé, créditée « Deezer » : pochettes d'albums, photos d'artistes, images de genres et de playlists pour les catégories et les genres), puis MusicBrainz et Cover Art Archive pour une pochette, Wikidata et Commons pour une photo d'artiste. Pendant le choix, les vignettes s'affichent depuis la source, sans référent. Seule l'image choisie est copiée dans RustFS, depuis une liste fermée d'hôtes en https, avec sa source, son auteur et sa licence ; elle est ensuite servie par `GET /api/images/:id` derrière la session. Les images comptent dans le quota. Après chaque conversion, la tâche `complete-track` du worker (`apps/worker/src/complete-track.ts`) complète ce qui manque, sans jamais remplacer ce que l'admin a saisi : la pochette et le genre de l'album que Deezer donne au même titre du même artiste (correspondance exacte ; genre rapproché d'un genre existant, sinon créé), et les paroles de **LRCLIB** (API publique sans clé : même artiste, durée à 2 s près, synchronisées d'abord, `packages/shared/src/lrclib.ts`) ; sinon rien ne change.
- **Listes admin :** pages de 50 côté API (`skip`/`take`, total compté à part), recherche, filtres et tri dans l'adresse (`?q=…&etat=…&genre=…&categorie=…&artiste=…&paroles=sans&tri=…&page=…`) ; les imports récents (`GET /admin/imports?page=…`) et les auditeurs (`GET /admin/listeners?q=…&page=…`) aussi. Les filtres et les fenêtres « Ranger dans… » et « Donner un genre… » cherchent par le serveur (`GET /admin/choices/:kind?q=…`, 30 résultats au plus), jamais toute la liste. Les actions groupées (`POST /admin/tracks/bulk`) portent sur les morceaux cochés (`ids`) ou sur tous ceux que la recherche et les filtres gardent (`filter`) ; la suppression se fait morceau par morceau dans la requête (assez pour quelques centaines). Catégories et genres restent en une liste filtrée dans le navigateur, par pages de 50.
- **Équipe et auditeurs :** `GET /admin/members` ne rend que l'équipe (super admin et admins) ; les proches invités sont sur `/admin/auditeurs`, cherchés et paginés côté API.
- **Titres likés et playlists :** tables `track_like` (un par compte et morceau) et `playlist` / `playlist_track` (position, un morceau une fois). Les routes `/likes` et `/playlists` (`apps/api/src/routes/collection.ts`) filtrent toujours par le compte connecté : la playlist d'un autre répond 404, sauf si son auteur l'a partagée (`sharedAt`) ; elle se lit alors par tous les membres, et chacun peut la garder dans sa bibliothèque (`playlist_save`, effacé quand le partage s'arrête). Seul l'auteur la modifie. Les morceaux s'ajoutent et se retirent par lots (`POST` et `DELETE /playlists/:id/tracks`, `trackIds`, 1 000 au plus) : un seul depuis le menu d'un morceau, ou une sélection ; ceux déjà présents restent à leur place. La pochette d'une playlist est l'image que son auditeur a envoyée (`coverId`, comptée dans le quota, effacée quand elle est remplacée ou la playlist supprimée), sinon une des huit teintes de la marque (`tone`, `BRAND_TONES` dans `packages/shared`), sinon la mosaïque de ses morceaux. Elles ne montrent que les morceaux que le compte peut écouter (`cards.ts`, partagé avec l'écoute). Côté web, les morceaux aimés sont gardés dans un petit store (`features/collection/likes.ts`, chargé par `/likes/ids` à l'ouverture) pour que les cœurs suivent partout, lecteur compris.
- **Recherche sans accents :** morceaux et artistes ont une colonne `searchKey` (`lower(unaccent(titre ou nom))`) tenue par un déclencheur PostgreSQL ; la requête est pliée de la même façon par `searchFold` (`@ondify/shared`). Catégories et genres, peu nombreux, sont filtrés en mémoire.
- **Images par défaut :** sans image, une pochette ou une photo d'artiste est dessinée dans le navigateur par DiceBear (style Waves, aux tons de la marque), à partir de l'identifiant ; un compte a un visage Notionists Neutral. Rien n'est stocké ni demandé à un service extérieur. Une catégorie ou un genre se dessine avec sa propre teinte et, dans le coin, l'image choisie dans l'admin, sinon ses dernières pochettes publiées, que `/shelf` renvoie. Une playlist ou une catégorie sans pochette réelle prend un dégradé de sa teinte (jamais les vagues d'un morceau) ; « Titres likés », un dégradé Sable. En haut d'une playlist, d'une catégorie, d'un genre ou d'un artiste, la couleur dominante de son image (lue dans le navigateur sur 16 × 16 pixels, `lib/ambient-tone.ts`) se fond dans la page, sur toute sa largeur ; la barre latérale, à moitié transparente (le même #181818 sur le fond de la page), la laisse passer, et la barre du haut reste transparente tant que la page n'a pas défilé.
- **Stockage de secours :** les variables `S3_*` pointent vers R2 au lieu de RustFS. La recopie se fait avec `rclone sync`, documentée dans Admin · Stockage et dans le README.
- **Agents :** chaque action admin est une route de l'API validée par un schéma Zod. Les outils WebMCP (`features/admin/agent-tools.ts` : lister, remplir et publier une fiche, catégories, artistes, pochettes et photos, lien d'invitation) sont enregistrés dans le layout `/admin` quand `document.modelContext` existe, et retirés en le quittant. Ils appellent ces mêmes routes avec la session de l'admin, puis rafraîchissent la page. Aucun outil ne supprime.
- **Genres :** table `genre` (nom, position, image choisie), un genre au plus par morceau. L'admin les gère sur `/admin/genres` (ordre par flèches : `POST /api/admin/genres/:id/move` renumérote tout dans une transaction). À la fin de la conversion, le worker reprend l'étiquette `genre` du fichier quand elle nomme un genre existant (« Hip-Hop/Rap » trouve Rap, sans tenir compte des accents), sans écraser celui choisi dans la fiche. Les tuiles n'affichent que les genres qui ont un morceau publié.
- Pas d'e-mail, pas de paiement, pas de webhook.

## Développement local

1. `bun install`
2. `bun run services:up` : PostgreSQL et RustFS dans Docker.
3. `bun run dev` : web, API et worker.
4. Ouvrir http://localhost:3190 (utiliser `localhost`, pas `127.0.0.1`, sous Windows).
5. Console RustFS : http://localhost:9119, bucket `ondify`.
