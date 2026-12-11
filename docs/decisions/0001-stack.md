# 0001 · Stack

Date : 2026-12-09 · Statut : proposée (validée à l'arrêt 3)

## Contexte

Ondify est le lecteur de musique personnel du propriétaire. Il est auto-hébergé sur son serveur Hostinger et sans publicité. On y importe ses morceaux, beaucoup créés par IA. On les classe, puis on les écoute avec les paroles en direct, même hors ligne. Quelques proches y entrent sur invitation, moins de 10 personnes.

Besoins cochés dans la grille :
- **Type d'app :** web d'abord, mobile et télé plus tard. (« Pour un début, on aura une version web », `brief.md`.)
- **Hors ligne :** « Écoute hors ligne : appli web installable, téléchargement d'un morceau ou d'un album dans l'appli » (`features.md`).
- **Calcul lourd ou long :** « WAV et FLAC convertis en AAC 256 kbit/s à l'import » et « calage automatique sur la musique » (`features.md`).
- **Fichiers :** « Stockage S3 : RustFS par défaut, Cloudflare R2 réglable en secours » (`features.md`).
- **Comptes et rôles :** super admin, admin, auditeur (`actors.md`).
- **E-mails :** non coché. Aucun e-mail n'est envoyé. « L'admin génère un lien d'invitation et l'envoie lui-même (WhatsApp, e-mail…) » (`actors.md`).
- **Hébergeur imposé :** « son serveur Hostinger (KVM 4 ou KVM 8) » ; « on va utiliser le stockage natif du serveur » (`brief.md`).
- **Agents IA dans l'admin (WebMCP) :** « Actions de l'admin ouvertes aux agents IA par WebMCP » (`features.md`, ajouté le 2026-12-09).

Non cochés : temps réel, SEO (pas de page publique), paiements, organisations (une seule bibliothèque), API publique (le mobile viendra plus tard), administration séparée (les admins écoutent aussi), graphiques, avatars.

## Décision

| Brique | Choix | Raison liée au produit | Alternatives écartées | Fiche |
|---|---|---|---|---|
| Exécution | Bun | Monorepo, API, worker et scripts avec un seul outil | Node : plus lent à installer, deux outils au lieu d'un | `catalog/bun.md` |
| Web | TanStack Start 1.170 | Lecteur qui continue en changeant de page, fonctions serveur, une seule origine avec `/api` relayé | Next.js : rien ne l'impose ici | `catalog/tanstack-start.md` |
| API | Elysia 1.4 | Import en flux, lecture des fichiers par plages (`Range`), file de tâches, Better Auth monté sur `/api/auth` | NestJS : trop lourd pour une personne ; Elysia 2 encore en préversion (rc.7) | `catalog/elysia.md` |
| Worker | App `worker` sous Bun, avec ffmpeg dans son conteneur | La conversion WAV/FLAC → AAC et l'extraction des pochettes prennent des secondes par morceau : hors de l'API | Rust : ffmpeg fait le travail lourd, Bun ne fait que l'orchestrer | `catalog/rust.md` (écarté) |
| Authentification | Better Auth 1.7, e-mail et mot de passe, inscription fermée, plugin `admin` pour les rôles | Trois rôles de `actors.md`, invitations à usage unique, aucune inscription libre | Supabase Auth : une plateforme entière pour trois rôles | `catalog/better-auth.md` |
| Base de données | PostgreSQL 17 (image du setup) | Morceaux, fiches, paroles, invitations, tâches du worker dans une seule base | Convex, Supabase : pas de temps réel, et tout reste sur le serveur du propriétaire | `catalog/postgresql.md` |
| ORM | Prisma 7.10, épinglé sur 7 | Adaptateur Better Auth et migrations | Prisma 8 : préversion (8.0.0-rc.42), non prise en charge par l'adaptateur Better Auth | `catalog/prisma.md` |
| Validation | Zod 4 | Schémas partagés entre le web, l'API, le worker et les outils WebMCP | Valibot : rien ne le demande | `catalog/zod.md` |
| Interface | UI SDK de Vercel (`@ui-sdk/react` 0.1.0-beta.24), sans style, mis aux couleurs d'Ondify | Demandé par le propriétaire. Il gère le clavier, le focus et l'ARIA des curseurs, tiroirs, jauges et messages, et il sait exposer l'interface aux agents par WebMCP | shadcn/ui (défaut Groundwork) : écarté pour ne pas avoir deux bibliothèques de composants ; il reste le repli si UI SDK bloque pendant sa bêta | `catalog/shadcn.md` (écarté) |
| Icônes | Phosphor (`@phosphor-icons/react` 2.1.10, MIT), poids light et fill | Validé avec les écrans : trait fin, vocabulaire musical complet | Hugeicons (défaut Groundwork) : jugé trop chargé pour ce ton ; Lucide : trop répandu | `catalog/hugeicons.md` (écarté) |
| Images par défaut | DiceBear (`@dicebear/core` 11.2, MIT ; `@dicebear/styles` 11.2 ; Waves, CC0 1.0 ; Toon Head, CC BY 4.0, par ToonHead) | Demandé le 2026-12-09 : des ondes aux tons de la marque pour les pochettes et les artistes sans image. Le 2026-12-11, les visages passent de Notionists Neutral à Toon Head (un personnage cartoon, fond aux tons de la marque), dessinés par l'API pour que le web et le téléphone montrent le même. Sans appel externe | Styles colorés génériques (Avataaars, Bottts) ; l'API HTTP de DiceBear (appel externe, rien hors ligne) | `catalog/dicebear.md` |
| E-mails | Aucun au MVP | Les liens (invitation, mot de passe oublié) sont créés dans l'admin et envoyés par l'admin lui-même | React Email, Mailpit et Resend : rien à envoyer | `catalog/react-email.md` (écarté) |
| Stockage | RustFS 1.0.7 en conteneur, sur le disque du serveur, en production comme en local | Décision du propriétaire : les 200 Go du serveur, un quota par bucket en filet de sécurité | Garage : AGPL, sans console web | `catalog/rustfs.md` |
| Stockage de secours | Cloudflare R2, mêmes variables `S3_*` | Changer de serveur sans toucher au code ; recopie avec rclone | Aucune autre | `catalog/cloudflare-r2.md` |
| Images des fiches | Pochette intégrée au fichier, MusicBrainz et Cover Art Archive, Wikidata et Wikimedia Commons, import à la main | Gratuit, sans clé, licence de chaque photo d'artiste lisible par l'API de Commons | API Spotify : Premium obligatoire, 5 utilisateurs au plus, interdiction de garder ou de flouter les images | — |
| Calage des paroles | Service `align` : Python 3.13, faster-whisper 1.2 (MIT, sur CTranslate2), FastAPI ; modèle Whisper small en int8, sur le processeur | Les paroles des morceaux IA sont connues : transcrire avec le temps de chaque mot puis rapprocher les mots des lignes suffit, sans carte graphique | WhisperX (BSD-2-Clause) : tire PyTorch, plusieurs Go d'image pour un calage au phonème inutile ici ; un service payant : contraire au choix de tout garder sur le serveur | — |
| Découvrir | API Jamendo (v3.0, identifiant gratuit) et API Audius (sans clé) | Demandé le 2026-12-09 : écouter aussi des morceaux d'autres plateformes. Elles permettent l'écoute dans une appli tierce non commerciale | YouTube, Spotify, Apple Music : lecteur imposé, publicités ou abonnement, pas d'écoute en arrière-plan ; les téléchargeurs non officiels (méthode Mornye) : contraires aux conditions et fragiles | — |
| Immersion (à l'essai) | three 0.187.0 (MIT), chargé seulement à l'ouverture de l'immersion, dans le worker de dessin | Demandé le 2026-12-10 : des scènes en volume (fourrure, formes, neige) qui restent belles sans musique ; lumières, matières douces ou brillantes et compilation en arrière-plan déjà prêtes | WebGL2 écrit à la main (six scènes précédentes) : trop de code pour des objets éclairés ; Babylon.js : plus lourd pour le même besoin ; Butterchurn (MilkDrop) : style psychédélique, droits des préréglages flous | — |
| Agents | WebMCP (`document.modelContext.registerTool`) dans l'espace admin | Demandé par le propriétaire pour déléguer les tâches répétitives à des agents | Un serveur MCP à part : à ajouter plus tard si un agent hors navigateur en a besoin | — |
| Livraison | Docker, images sur GHCR, Compose sur le KVM Hostinger | Un conteneur par app, avec la base et RustFS internes | Hébergement géré : contraire au choix du propriétaire | `catalog/docker-ghcr.md` |
| Mobile (plus tard) | À trancher à la phase mobile : Expo Exact ou Expo (React Native, SDK 58) | Demandé par le propriétaire | — | `catalog/expo.md` |

## Conséquences

- **Écarts à la stack par défaut, tous liés au produit :**
  - UI SDK à la place de shadcn/ui ;
  - Phosphor à la place de Hugeicons ;
  - pas d'e-mails ;
  - RustFS en production, alors que la fiche le réserve au local ;
  - une app `worker`.
- **Pas de recette Groundwork pour le worker :** le setup signale `no_recipe`. On le crée avec `bun init`, et ffmpeg s'ajoute à son image en phase 2.
- **UI SDK est en bêta :** les noms de composants peuvent changer, donc il faut épingler la version. Il n'a pas de CLI qui copie les composants : on les importe depuis npm (`@ui-sdk/react/slider`) et on les habille avec nos styles. Son skill `ui-sdk` couvre aussi WebMCP.
- **Phosphor n'a pas publié depuis mai 2025 :** stable mais calme. Les chemins SVG du paquet `@phosphor-icons/core` peuvent être repris (MIT) si le paquet React est abandonné.
- **Prisma :** `npm latest` pointe sur une préversion 8. On installe toujours avec `@7`, ce que fait déjà le setup.
- **PostgreSQL 19 est sorti le 2026-11-19 :** on garde la 17 du setup, maintenue jusqu'en 2029. La montée de version se fera hors MVP.
- **RustFS :** le setup pose l'image 1.0.5 en local. Elle passe en 1.0.7 en phase 2, quand RustFS entre aussi dans le Compose de production.
- **Hors ligne :** TanStack Start n'a pas de guide PWA, et vite-plugin-pwa a un ticket ouvert avec ses builds de production (TanStack/router#4988). On écrit donc le manifeste et le service worker à la main (phase 6).
- **WebMCP :**
  - la spécification est un brouillon du groupe Web Machine Learning du W3C, écrit par Google et Microsoft ;
  - Chrome le propose en essai d'origine (versions 149 à 162), et aucun navigateur ne l'active par défaut ;
  - l'appli marche entièrement sans : les outils ne s'enregistrent que si `document.modelContext` existe.
- **Better Auth :** il faut vérifier en phase 1 que `createUser` (plugin `admin`) fonctionne avec `disableSignUp: true`. Sinon, le compte invité se crée par l'adaptateur interne, côté serveur.
- **Sans e-mail, pas de vérification d'adresse :** l'adresse sert d'identifiant, et c'est le lien d'invitation qui prouve qu'on a été invité.
- **Télé :** Expo Exact vise tvOS et Android TV, pas Tizen. La télé Samsung passera sans doute par la version web installée (à revoir avec la fiche de la télé).
- **Expo Exact :** il a moins de deux mois et n'est pas en version 1.0. Il utilise son propre langage d'interface, sans JSX ni greffons React Native. À revoir au début de la phase mobile.
