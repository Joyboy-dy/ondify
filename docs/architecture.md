# Ondify · architecture

Monorepo Bun. `apps/` contient ce qui tourne, `packages/` ce qui se partage. Une seule application web porte l'écoute et l'espace admin (`/admin`, visible des admins seulement).

## Apps

| Nom | Rôle | Framework | Port local | Conteneur | Domaine |
|---|---|---|---|---|---|
| `web` | Écoute (accueil, recherche, lecteur, hors ligne), connexion, invitation, espace admin, outils WebMCP | TanStack Start, UI SDK, Phosphor | 3190 | oui | à choisir (`ondify.app` était libre le 2026-12-08) |
| `api` | Comptes (Better Auth), fiches, import, lecture des fichiers, invitations, quota, file de tâches | Elysia sous Bun | 3191 | oui | aucun : relayée par `web` sur `/api` |
| `worker` | Conversion WAV/FLAC → AAC 256 kbit/s, extraction des pochettes et des métadonnées, recherche d'images (MusicBrainz, Commons) | Bun + ffmpeg | aucun | oui | aucun |

Plus tard : un service `align` (Python, WhisperX, BSD-2-Clause) pour caler les paroles en phase 5, sans port public. Puis l'app mobile (phase mobile, hors MVP).

## Paquets

| Paquet | Ce qu'il partage |
|---|---|
| `packages/shared` | Schémas Zod (morceau, artiste, catégorie, invitation, tâche), rôles et droits, formats des paroles (LRC). Ils servent aussi d'`inputSchema` aux outils WebMCP |
| `packages/db` | Schéma Prisma 7 et client : comptes Better Auth, morceaux, artistes, catégories, images, paroles, invitations, réglages (quota, stockage), tâches |

## Services

| Service | Image | Port local | En production |
|---|---|---|---|
| PostgreSQL | `postgres:17-alpine` | 5452 | Conteneur interne, volume nommé, sans port publié |
| RustFS (S3) | `rustfs/rustfs` (1.0.5 au setup, 1.0.7 en phase 2) | API 9019, console 9119 | Conteneur interne sur le disque du serveur, quota sur le bucket ; console accessible seulement par tunnel SSH |

Pas de Mailpit : l'appli n'envoie pas d'e-mail.

## Domaines

- Un seul domaine public, à choisir. Le conteneur `web` est publié derrière le proxy TLS du serveur.
- `/api/*` est relayé par `web` vers `api` en interne : pas de CORS, cookies propriétaires.
- Pas de `api.<domaine>` au MVP. Il viendra avec l'app mobile, seul client externe prévu.
- RustFS et PostgreSQL n'ont aucun domaine.

## Flux

```
navigateur ──► web (TanStack Start) ──/api──► api (Elysia) ──► PostgreSQL
                    │                            │   ▲
                    │ service worker             │   │ tâches (table jobs, FOR UPDATE SKIP LOCKED)
                    │ (Cache Storage, hors ligne)│   │
                    │                            ▼   │
                    │                         RustFS (S3) ◄── worker (Bun + ffmpeg)
                    │                                            │
                    │                                            └─► MusicBrainz / Cover Art Archive,
                    │                                                Wikidata / Commons (1 requête/s, User-Agent)
                    └─ WebMCP (document.modelContext) : outils admin ──/api──► mêmes routes que l'interface
```

- **Import :** le fichier est envoyé en flux à `POST /api/imports`. L'API vérifie le quota avant d'écrire, puis enregistre l'original temporaire dans RustFS et crée une tâche. Le worker la reprend : empreinte (doublons), conversion si WAV ou FLAC, pochette intégrée, durée. Il écrit le fichier final et supprime l'original.
- **Écoute :** `GET /api/tracks/:id/audio` vérifie la session et lit RustFS par plages (`Range`). Le relais `/api` doit transmettre `Range` et la réponse en flux, à vérifier en phase 4. Les URL signées directes vers RustFS sont écartées, car elles exigeraient d'exposer RustFS.
- **Hors ligne :** le service worker garde les fichiers téléchargés et les pochettes dans Cache Storage, et la liste dans IndexedDB.
- **Images :** une copie de chaque image choisie va dans RustFS, avec sa source, son auteur et sa licence. L'appli ne pointe jamais vers une image distante.
- **Stockage de secours :** les variables `S3_*` pointent vers R2 au lieu de RustFS. La recopie se fait avec `rclone sync`, documentée dans l'admin (phase 2).
- **Agents :** chaque action admin est une route de l'API validée par un schéma Zod. Les outils WebMCP, enregistrés dans le layout `/admin` quand le navigateur les propose, appellent ces mêmes routes avec la session de l'admin. Une suppression demande une confirmation dans la page.
- Pas d'e-mail, pas de paiement, pas de webhook.

## Développement local

1. `bun install`
2. `bun run services:up` : PostgreSQL et RustFS dans Docker.
3. `bun run dev` : web, API et worker.
4. Ouvrir http://localhost:3190 (utiliser `localhost`, pas `127.0.0.1`, sous Windows).
5. Console RustFS : http://localhost:9119, bucket `ondify`.
