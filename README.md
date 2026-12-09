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

Services locaux (base de données) :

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

## Structure

- `apps/web` — tanstack-start (web, port 3190, container)
- `apps/api` — elysia (api, port 3191, container)
- `apps/worker` — bun (worker, container)
- `packages/shared` — zod (shared)
- `packages/db` — prisma (db)

## Documentation

- Produit : `docs/product/`
- Feuille de route : `docs/ROADMAP.md`
- Décisions : `docs/decisions/`
- Règles pour les agents : `AGENTS.md`
