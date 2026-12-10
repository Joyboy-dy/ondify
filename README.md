# Ondify

Lecteur de musique personnel, auto-hébergé et sans publicité : ses propres morceaux, y compris créés par IA, classés et écoutés partout avec les paroles en direct, même hors ligne.

## Prérequis

- [Bun](https://bun.sh) 1.3 ou plus
- Docker, pour les services locaux et les images de production
- git

## Installation

```bash
bun install
cp .env.example .env.local   # puis remplir les vraies valeurs locales
```

Services locaux (base de données, stockage RustFS) :

```bash
bun run services:up
```

## Commandes

| Commande          | Rôle                                                  |
| ----------------- | ----------------------------------------------------- |
| `bun run dev`     | Lance les apps en développement                       |
| `bun run check`   | Formatage, lint, types, tests et contrôles du projet  |
| `bun run test:e2e` | Parcours critiques dans Edge, sur une base de test à part |
| `bun run build`   | Build de production                                   |
| `bun run services:up` / `services:down` | Démarre ou arrête les services locaux |

## Production

Images publiées sur GHCR par `.github/workflows/release.yml` (`api`, `web`, `worker`, `align`, `backup`),
lancées sur le serveur avec Compose, à côté de PostgreSQL et de RustFS :

```bash
cp .env.production.example .env.prod   # remplir les secrets, sur le serveur uniquement
docker compose -f deploy/compose.yaml --env-file .env.prod up -d
```

Le guide pas à pas pour le serveur est dans `docs/deploiement.md`.

Seul `web` est publié, sur `127.0.0.1:3000` : un proxy TLS (Caddy, Traefik…) le sert au public.
L'API crée le bucket `ondify` au démarrage. Le premier calage automatique des paroles télécharge le
modèle de transcription (environ 500 Mo) dans le volume `align-models` : il prend quelques minutes de plus.

**Import par lien (Reclip).** Mettre l'adresse de Reclip dans `RECLIP_URL` et une clé d'API créée
avec `reclip-core keys create` dans `RECLIP_API_KEY`. Vides, le champ de lien n'apparaît pas.

**Filet de sécurité sur le stockage.** Le quota de l'appli se règle dans Admin · Stockage. En plus,
poser un quota sur le bucket dans la console RustFS, un peu au-dessus de celui de l'appli :

```bash
ssh -L 9001:127.0.0.1:9001 <serveur>   # puis http://localhost:9001, bucket ondify, Settings › Bucket Quota
```

**Passer sur Cloudflare R2** (changement de serveur, copie ailleurs) :

1. Dans Cloudflare, créer un bucket R2 `ondify` et une clé d'accès en lecture et écriture.
2. Sur le serveur, `rclone config` : un accès `rustfs` (S3, fournisseur Other, adresse
   `http://127.0.0.1:9000`, clés `RUSTFS_*`) et un accès `r2` (S3, fournisseur Cloudflare).
3. Recopier, autant de fois que voulu (seules les différences passent) :
   `rclone sync rustfs:ondify r2:ondify --progress`
4. Dans `.env.prod`, remplir `S3_ENDPOINT` (`https://<compte>.r2.cloudflarestorage.com`),
   `S3_ACCESS_KEY_ID` et `S3_SECRET_ACCESS_KEY`, puis relancer la commande `up -d` ci-dessus.
   Admin · Stockage affiche alors R2 comme stockage utilisé.

## Structure

- `apps/web` — tanstack-start (web, port 3190, container)
- `apps/api` — elysia (api, port 3191, container)
- `apps/worker` — bun (worker, container)
- `apps/align` — python, faster-whisper (calage des paroles, container)
- `packages/shared` — zod (shared)
- `packages/db` — prisma (db)

## Documentation

- Produit : `docs/product/`
- Feuille de route : `docs/ROADMAP.md`
- Décisions : `docs/decisions/`
- Règles pour les agents : `AGENTS.md`
