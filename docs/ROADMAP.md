# Ondify — Plan de développement

Ce document est la référence de progression du projet. Chaque phase se termine par une
vérification (lint, types, build, parcours principaux) avant de passer à la suivante.
Une phase n'empiète pas sur la suivante.

Légende : ✅ terminé · 🚧 en cours · ⏳ à venir

---

## Phase 0 — Fondation technique ✅

- Monorepo Bun : `apps/web` (TanStack Start), `apps/api` (Elysia), `apps/worker` (créé avec `bun init`, pas de recette Groundwork), `packages/shared` (Zod) et `packages/db` (Prisma 7).
- Services locaux dans Docker : PostgreSQL 17 (port 5452) et RustFS (API 9019, console 9119).
- `/api` relayé par le web vers l'API ; ports fixes : web 3190, API 3191.
- `deploy/Dockerfile` à plusieurs cibles, Compose de développement et de production, CI et publication sur GHCR.
- AGENTS.md, règles, skills, variables d'environnement d'exemple, `bun run check` au vert.
- Page de bienvenue aux couleurs d'Ondify (Nuit, Lin, Sable ; Manrope) sur http://localhost:3190.

## Phase 1 — Authentification complète ✅

Ajoute Better Auth 1.7 (`bun add better-auth`, plugin `admin`), UI SDK (`@ui-sdk/react` et `@ui-sdk/core`, versions épinglées) et Phosphor (`@phosphor-icons/react`, import `/ssr` côté serveur).

- **Connexion :**
  - par e-mail et mot de passe seulement : `emailAndPassword.disableSignUp: true`, aucun fournisseur social ;
  - limite de tentatives (rate limit de Better Auth) et message d'erreur unique, qui ne dit pas si le compte existe ;
  - déconnexion depuis le menu du compte.
- **Premier compte, le super admin :**
  - son e-mail est dans `SUPER_ADMIN_EMAIL` ;
  - au premier démarrage sans super admin, l'API écrit dans ses journaux un lien de création à usage unique, valable 24 h ;
  - ce lien ouvre « Crée ton mot de passe » : le compte naît avec le rôle super admin ;
  - sans ce lien, personne ne peut réclamer cette adresse avant le propriétaire ;
  - le super admin ne peut être ni rétrogradé ni banni depuis l'interface.
- **Invitations :**
  - table `invitation` : jeton aléatoire de 128 bits stocké haché, rôle (auditeur, ou admin si c'est le super admin qui invite), expiration à 7 jours, `usedAt`, `usedBy`, `revokedAt`, `createdBy` ;
  - l'écran Admin · Invitations crée le lien, le copie, affiche les états en toutes lettres et permet de révoquer ;
  - `/i/:jeton` ouvre l'écran Rejoindre (nom, e-mail, mot de passe) ;
  - le compte est créé côté serveur dans une transaction qui marque le lien utilisé ; à tester en premier : `createUser` du plugin `admin` avec l'inscription fermée ;
  - un lien expiré, déjà utilisé ou révoqué affiche un message clair : demander un nouveau lien à la personne qui l'a envoyé.
- **Mot de passe oublié, sans e-mail :**
  - la page de connexion dit de demander un lien à la personne qui gère l'appli ;
  - dans Admin · Équipe, l'admin crée un lien de réinitialisation à usage unique, valable 24 h, et l'envoie lui-même ;
  - la page de réinitialisation demande le nouveau mot de passe, puis ferme toutes les sessions du compte ;
  - un lien expiré ou déjà utilisé affiche un message clair.
- **Vérification d'adresse :** aucune, puisqu'aucun e-mail n'est envoyé. L'adresse sert d'identifiant, et le lien d'invitation prouve qu'on a été invité.
- **Rôles** (matrice de `actors.md`, contrôle d'accès du plugin `admin`) :
  - super admin : tout, plus l'équipe, le quota et le stockage de secours ;
  - admin : importer, modifier et supprimer des morceaux et des fiches, gérer les paroles, inviter et retirer des auditeurs ;
  - auditeur : écouter, découvrir, télécharger.
  - Retirer l'accès d'une personne : `banUser` et fermeture de ses sessions.
- **Organisations :** aucune, une seule bibliothèque.
- **Protection des espaces :**
  - tout demande une session, sauf la connexion, `/i/:jeton` et la réinitialisation ;
  - sans session, redirection vers la connexion avec retour à la page demandée ;
  - connecté, les pages de connexion et d'invitation renvoient à l'accueil ;
  - `/admin` est réservé aux admins (403 sinon), le stockage et l'équipe au super admin ;
  - chaque route de l'API vérifie le rôle, et pas seulement l'interface.
- **Interface :**
  - erreurs traduites en français et états de chargement sur chaque bouton ;
  - écrans Connexion et Rejoindre fidèles au canevas validé, avec affichage du mot de passe (UI SDK Password Input) ;
  - icônes Phosphor, pas d'avatars.
- **Mode de développement :** comptes de test (super admin, admin, auditeur) créés par un script de seed, mots de passe de test dans le fichier de seed, et lien de premier compte affiché dans la console.
- **Tests E2E :**
  - premier compte du super admin ;
  - invitation puis rejoindre ;
  - lien expiré ou déjà utilisé ;
  - connexion et déconnexion ;
  - un auditeur refusé sur `/admin`.

## Phase 2 — Stockage, import et conversion ✅

- Client S3 (`Bun.S3Client`) sur les variables `S3_*`, bucket `ondify` créé au démarrage en local.
- RustFS 1.0.7 ajouté au Compose de production (volume sur le disque du serveur, console non publiée), quota sur le bucket en filet de sécurité.
- Import par le navigateur, plusieurs fichiers à la fois, en flux vers l'API. Le quota de l'appli est vérifié avant d'écrire ; un import refusé affiche l'espace utilisé, l'espace restant et le lien vers le réglage.
- Table `jobs` dans PostgreSQL. Le worker la lit avec `FOR UPDATE SKIP LOCKED` et réessaie avec un délai croissant.
- Worker : image avec ffmpeg. Il fait :
  - l'empreinte du fichier (doublons) ;
  - la conversion WAV et FLAC → AAC 256 kbit/s (M4A) ;
  - rien sur les MP3 et M4A, gardés tels quels ;
  - la durée, les tags et la pochette intégrée ;
  - la suppression de l'original temporaire.
- Écran Admin · Importer : états en toutes lettres, progression de la conversion, doublon ignoré, refus.
- Écran Admin · Stockage (super admin) : espace utilisé, quota réglable, emplacement des fichiers, réglage de R2 et marche à suivre `rclone sync`.

## Phase 3 — Fiches, catégories et images ✅

- Fiche morceau : titre, artiste (choisir ou créer), catégories, licence. La case « généré par IA » range le morceau dans la catégorie IA. Un morceau reste invisible aux auditeurs tant que sa fiche n'est pas enregistrée.
- Fiche artiste : nom, photo, bio, liens, morceaux. Gestion des catégories.
- Images, dans l'ordre :
  - pochette intégrée au fichier ;
  - recherche dans MusicBrainz et Cover Art Archive (une requête par seconde, User-Agent `Ondify/<version> (<contact>)`) ;
  - photo d'artiste par Wikidata (P18), avec sa licence et son auteur lus dans Wikimedia Commons ;
  - import à la main.
  L'admin choisit parmi les propositions ; une copie va dans RustFS avec la source et le crédit.
- Composants UI SDK de l'admin : Field, Combobox, Switch, File Input, Segmented Control, Alert Dialog, Toast.

## Phase 4 — Écoute ✅

- Accueil : reprise de la dernière écoute, ajouts récents, catégorie IA, artistes. Recherche par titre ou par artiste. Pages catégorie, artiste et album.
- Lecteur persistant entre les pages :
  - file d'attente (glisser pour réordonner), suivant et précédent, aléatoire et répétition ;
  - barre de lecture en onde (UI SDK Slider), volume ;
  - raccourcis clavier : Espace, ←, →, L, Q ;
  - Media Session API (commandes du système et de l'écran verrouillé).
- Lecteur plein écran (web) et lecteur mobile (UI SDK Drawer), fidèles au canevas.
- Lecture par plages (`Range`) à travers le relais `/api`, à vérifier dès le début de la phase.

## Phase 5 — Paroles ✅

- Paroles stockées en LRC. Admin : coller les paroles, voir le calage sur la forme d'onde et corriger une ligne à la main.
- Service `align` (Python, faster-whisper, MIT) dans son conteneur, sur le processeur du serveur. Il cale les paroles connues ; le worker lui confie la tâche et signale les lignes incertaines.
- Paroles en direct dans le lecteur : ligne en cours en clair, défilement, toucher une ligne pour y aller.

## Phase 6 — Hors ligne et agents ✅

- Appli installable : manifeste et service worker écrits à la main (pas de vite-plugin-pwa : TanStack/router#4988).
- Télécharger un morceau ou un album : fichiers et pochettes dans Cache Storage, liste dans IndexedDB, place utilisée affichée, reprise au retour du réseau. Écran Hors ligne fidèle au canevas.
- Outils WebMCP de l'espace admin (`document.modelContext.registerTool`, seulement si le navigateur le propose), avec le skill `ui-sdk` :
  - créer, renommer et ranger des catégories ;
  - remplir une fiche morceau ou artiste ;
  - chercher et poser une pochette ou une photo ;
  - lister les morceaux sans fiche ;
  - créer un lien d'invitation.
  Mêmes routes et mêmes droits que l'admin connecté ; une suppression demande une confirmation dans la page.
- Tests E2E : écouter hors ligne (réseau coupé dans le navigateur de test).

## Phase 7 — Découvrir ✅ (retirée en phase 8)

Demandée par le propriétaire le 2026-12-09 : écouter aussi des morceaux venus d'autres plateformes, à part des catégories d'Ondify.

- Page Découvrir dans l'espace d'écoute : des morceaux d'artistes indépendants venus de Jamendo (licences Creative Commons) et d'Audius. Tendances de la semaine, par genre, et recherche.
- Les morceaux passent par le lecteur d'Ondify (file, reprise, commandes du système) ; le navigateur lit directement le flux de la plateforme.
- Ni téléchargement, ni copie dans la bibliothèque, ni paroles : les conditions de Jamendo interdisent l'écoute hors ligne, celles d'Audius tout cache au-delà de la session. Pour garder un morceau, on le télécharge sur le site de la plateforme quand elle le permet, puis on l'importe.
- Chaque morceau crédite l'artiste et la plateforme, avec un lien vers sa page (exigé par Jamendo).
- L'API interroge les plateformes : Jamendo avec `JAMENDO_CLIENT_ID` (gratuit, sur devportal.jamendo.com ; vide, Jamendo n'apparaît pas), Audius sans clé. Elle garde les tendances quelques minutes en mémoire, et la page reste utilisable quand une plateforme ne répond pas.
- Tests : la traduction des réponses des deux plateformes en morceaux, sans réseau. Pas de test E2E : il dépendrait de services extérieurs.

## Phase 8 — Bibliothèque seule, genres et couvertures ✅

Demandée par le propriétaire le 2026-12-09 : ne plus dépendre d'Audius ni de Jamendo (chargements lents, images en panne, recherche peu fiable). Tout ce qui s'écoute est dans la bibliothèque d'Ondify.

- Retirer Découvrir : page, entrée du menu, recherche sur les plateformes, lecture par redirection, code de l'API et `JAMENDO_CLIENT_ID`.
- **Genres**, gérés dans l'admin comme les catégories : nom, pochette choisie (envoyée, ou celle d'un de ses morceaux), ordre d'affichage. Un morceau a au plus un genre, choisi sur sa fiche ; à l'import, le genre écrit dans le fichier est repris quand il existe déjà.
- **Catégories** : une pochette choisie dans l'admin, sinon la mosaïque de leurs pochettes.
- Côté écoute : les genres en tuiles dans Rechercher et sur l'accueil, une page par genre ; la recherche trouve aussi les genres.

## Phase 9 — Import par lien et images automatiques ✅

- Coller un lien de morceau, d'album ou de playlist (Spotify, Deezer, Apple Music, SoundCloud, Bandcamp, YouTube Music…) dans Admin · Importer. L'API demande le fichier à **Reclip** (outil du propriétaire, `RECLIP_URL` et `RECLIP_API_KEY`, vides : le champ n'apparaît pas) ; le worker le télécharge en M4A, le range dans le stockage, puis la conversion habituelle reprend (doublons, quota, pochette et étiquettes du fichier).
- Un morceau venu d'un lien arrive rempli : titre, artiste (retrouvé par son nom, ou créé), pochette, genre quand le fichier en porte un ; licence « Tous droits réservés » ; visible dès qu'il est prêt. Tout reste modifiable.
- **Deezer** (API publique sans clé, usage personnel non commercial) pour les images : photo d'un artiste créé par un lien, prise quand le nom correspond exactement ; propositions de photos et de pochettes dans les fiches, avant MusicBrainz et Wikimedia.

## Phase 10 — Admin : recherche, filtres et actions groupées ✅

- Bibliothèque : filtres par genre, catégorie et artiste, « sans paroles », tri (récents, titre, durée) ; sélection de plusieurs morceaux pour les rendre visibles ou les masquer, les ranger dans une catégorie, leur donner un genre, les supprimer.
- Artistes : tri et filtre « sans photo ». Catégories et genres : recherche.
- Recherche sans accents pour les morceaux et les artistes, côté écoute comme côté admin (« beyonce » trouve Beyoncé) : extension `unaccent` de PostgreSQL. Les catégories et les genres l'ont déjà.

## Phase 11 — Favoris et playlists ✅

- « J'aime » sur chaque morceau (liste, lecteur) et une liste « Titres likés ».
- Playlists personnelles : créer, renommer, supprimer ; ajouter un morceau depuis une liste ou le lecteur, retirer, réordonner. Elles se lisent et se téléchargent comme une catégorie.
- Chaque auditeur voit seulement les siennes, dans sa bibliothèque.
- Pochette au choix : automatique (ses morceaux), une teinte de la marque, ou une image envoyée ; « Lecture aléatoire » à côté de « Tout lire », sur toutes les collections.
- Une playlist ou un album collé dans l'import par lien devient une catégorie de la bibliothèque, avec la pochette de la plateforme ; le même lien recollé la complète.
- Une playlist se partage avec les proches (menu ⋮) : chaque membre la voit sur l'Accueil, l'écoute et peut l'ajouter à sa bibliothèque ; seul son auteur la modifie.
- Plusieurs morceaux d'un coup : sélection dans une liste (Ctrl+clic ou « Sélectionner »), puis ajout à une playlist, déplacement vers une autre ou retrait.

## Phase 12 — Mise en ligne 🚧

- Guide pas à pas pour le KVM Hostinger : `docs/deploiement.md` (images GHCR, `.env.prod`, proxy HTTPS, premier compte, mises à jour). ✅
- Première version publiée (étiquette `v1.0.0`, images `1` et `latest`) ; la production suit les étiquettes `v1.x.y`. ✅
- Domaine, serveur et premier démarrage, par le propriétaire.
- Sauvegarde automatique de la base et des morceaux hors du serveur, avec un essai de restauration : service `backup`, procédure dans `docs/deploiement.md`. ✅ Reste au propriétaire : le bucket R2, son jeton et la clé age.

## Phase 13 — Application mobile Android ⏳

Choix et raisons : `docs/decisions/0002-mobile.md` (Exact, dossier `apps/mobile`, l'écoute du web sans aucune entrée d'administration).

1. Installer Exact (copie locale hors du dépôt, Rust nightly, outils Android) ; créer `apps/mobile` hors de l'espace de travail Bun de la racine ; un premier écran sur le téléphone.
2. API : jeton de session (plugin `bearer`) et liens signés pour le son et les images, avec leur test.
3. Connexion et déconnexion ; la session gardée dans un secret du téléphone. L'invitation se termine sur le web, puis on se connecte dans l'appli.
4. Accueil, Rechercher, Explorer, Bibliothèque (Titres likés, playlists, catégories, artistes, genres), « Tout voir » et pages de collection ; playlists : créer, renommer sur place, pochette, partager, garder celle d'un proche, supprimer ; sélection multiple (ajouter, déplacer, retirer).
5. Lecteur : mini-lecteur, plein écran, file « À suivre », aléatoire, « J'aime » ; écran verrouillé, notification et casque.
6. Paroles en direct.
7. Hors ligne : téléchargements finis par le système, page Hors ligne, effacement à la déconnexion.
8. APK signé installé sur le téléphone ; guide dans `README.md` ou `docs/`. ✅ (version 1.0.0, `docs/mobile.md`)

Hors de cette phase : administration (jamais dans l'appli), immersion, pochette importée depuis le téléphone, iPhone, télé.
Vérification : `verify android` sur le téléphone, et les parcours « Écouter avec les paroles en direct » et « Écouter hors ligne » refaits à la main sur le téléphone.

## Journal

- **2026-12-09 · Phase 0 terminée.** Setup Groundwork, `bun run check` au vert, dépôt GitHub privé créé à la demande du propriétaire.
- **2026-12-09 · Phase 1, API et écrans livrés ; reste les tests E2E.** Écarts au plan ci-dessus :
  - une seule table `access_link` pour les trois sortes de liens (invitation, nouveau mot de passe, premier compte), jeton haché, au lieu d'une table `invitation` ;
  - pas de transaction commune avec Better Auth : le lien est réservé par une mise à jour atomique, puis `createUser` crée le compte ; en cas d'échec, le lien est rendu ;
  - Admin · Équipe est ouvert aux admins, qui n'agissent que sur les auditeurs ; le propriétaire agit sur tous les comptes sauf le sien ;
  - un auditeur qui ouvre `/admin` est renvoyé à l'accueil ; l'API, elle, répond 403 ;
  - un lien envoyé ne peut plus être recopié (seule son empreinte est gardée) : sa ligne propose seulement « Révoquer » ;
  - le seed crée l'admin et l'auditeur de test, jamais le propriétaire : son compte passe toujours par le lien de premier compte ;
  - tests E2E pas encore écrits (Playwright n'est pas installé) : les parcours ont été vérifiés à la main dans le navigateur, en clair et en sombre, de 390 à 1440 px, et par les tests de l'API.
- **2026-12-09 · Phase 1 terminée.** Tests E2E Playwright (`bun run test:e2e`) : premier compte, connexion et déconnexion, invitation puis rejoindre, lien déjà servi ou expiré, auditeur refusé sur `/admin` (page et API). Ils tournent dans Edge déjà installé, sur une base `ondify_e2e` à part, et pas dans la CI. Les formulaires d'accès envoient en `post` : un envoi avant le chargement complet ne met jamais le mot de passe dans l'adresse.
- **2026-12-09 · Phase 2 terminée.** Écarts au plan ci-dessus :
  - l'empreinte (doublons) est calculée par l'API pendant l'envoi, pas par le worker : un doublon est signalé tout de suite, et l'original n'attend pas une tâche pour être écarté ;
  - la place est réservée à l'envoi, sous un verrou PostgreSQL : deux envois simultanés ne dépassent jamais le quota ;
  - le bucket est créé au démarrage, en local comme en production, par une requête S3 signée à la main (`Bun.S3Client` ne sait pas créer de bucket) ;
  - le quota du bucket RustFS ne se règle pas par l'appli : il se pose à la main dans la console, par tunnel SSH (README) ; l'API et la console RustFS sont liées à `127.0.0.1` du serveur, pour rclone et le tunnel ;
  - le quota de l'appli va de 1 Go à 100 000 Go, en Go entiers ;
  - l'image du worker part d'Alpine (ffmpeg bien plus léger que sous Debian) ;
  - le Compose de production transmet enfin `SUPER_ADMIN_EMAIL` à l'API (oubli de la phase 1, l'API aurait refusé de démarrer) ;
  - tests E2E : import d'un morceau IA (conversion, case IA, doublon) et import refusé quota plein, puis quota agrandi.
- **2026-12-09 · Phase 3 terminée.** Écrans Admin · Bibliothèque (morceaux et catégories), fiche morceau, Admin · Artistes et fiche artiste ; un lien « Décrire » sur les imports prêts ; `/admin` ouvre la bibliothèque. Écarts au plan ci-dessus :
  - la recherche d'images tourne dans l'API, pas dans le worker : l'admin attend la réponse pour choisir. Une requête par seconde par processus de l'API, ce qui suffit tant qu'il n'y en a qu'un ;
  - les vignettes des propositions s'affichent depuis la source pendant le choix ; seule l'image choisie est copiée, puis servie derrière la session ;
  - la colonne `isAi` laisse place à la catégorie IA, créée par la migration avec les morceaux déjà cochés ; elle ne se renomme ni ne se supprime, et suit la case « Généré par IA » ;
  - les images comptent dans le quota, comme l'audio ;
  - Wikimedia sert ses vignettes depuis `thumb.wikimedia.org` en plus de `upload.wikimedia.org` : les deux hôtes sont admis ;
  - pas de Segmented Control ni de Toast : la fiche enregistrée ramène à la liste, où l'état « Visible » le confirme ; une catégorie se renomme dans sa ligne ;
  - la section Paroles de la maquette arrive en phase 5 ;
  - test E2E de l'import prolongé jusqu'à la fiche : la case IA est gardée, la licence choisie, et le morceau enregistré apparaît « Visible » dans la catégorie IA. La remise à zéro de la base de test recrée la catégorie IA.
- **2026-12-09 · Phase 4 terminée.** Accueil, recherche, pages catégorie et artiste, bibliothèque sur mobile, lecteur persistant, lecteur plein écran et file « À suivre ». Écarts au plan ci-dessus :
  - pas de page album : il n'y a pas de modèle d'album, seulement l'étiquette lue dans le fichier ;
  - l'onde de la barre de lecture est un motif dessiné (masque CSS), pas les vraies crêtes du morceau ;
  - un seul tiroir (UI SDK Drawer) sert de lecteur plein écran sur le web et de lecteur sur mobile ; L l'ouvre, Q y montre la file ;
  - la file se réordonne par sa poignée, à la souris, au doigt ou au clavier (Espace, flèches, Espace), avec une primitive maison bâtie sur `createReorder` d'UI SDK ;
  - la zone des paroles affiche « Pas encore de paroles » jusqu'à la phase 5 ;
  - un menu « Mon compte » remplace la barre de compte ; sur mobile, une page Bibliothèque remplace la colonne de gauche ;
  - la reprise (file, position, volume) est gardée dans le navigateur, par compte ;
  - l'audio n'est servi que pour les morceaux publiés, aux admins aussi. Bun l'envoie en morceaux, sans longueur totale ; `Content-Range` passe le relais `/api`, et suffit à Edge pour avancer dans un morceau (Safari pas vérifié) ;
  - l'entrée « Hors ligne » du menu arrive avec la phase 6 ;
  - corrigé en passant : Bun 1.3 lève parfois une erreur interne quand on parcourt le corps d'une requête avec `for await`, ce qui faisait échouer l'import de fichiers de quelques Mo ; l'API lit désormais le flux à la main ;
  - test E2E : l'import se prolonge jusqu'à la lecture sur l'accueil, et une requête par plage répond 206.
- **2026-12-09 · Retours du propriétaire sur l'usage quotidien.**
  - Formats : MP3 et AAC (M4A, MP4) restent tels quels, car les réencoder perdrait en qualité sans gagner de place ; un `.aac` nu est remis dans un M4A sans réencodage ; WAV, FLAC, AIFF, OGG, Opus et WMA passent en AAC 256 kbit/s. Un OGG ou un Opus peut en sortir un peu plus lourd : c'est le prix d'un format que tous les appareils lisent ;
  - thème sombre seul, le mode clair est retiré ;
  - les barres latérales restent fixes, seul le contenu défile ; le contenu est centré dans l'espace restant, avec une largeur maximale ;
  - Admin : page Catégories à part, recherche, filtre par état et pages de 50 dans la bibliothèque et les artistes (l'adresse garde la recherche et la page) ;
  - les boutons Enregistrer ne s'activent qu'après une modification ; une fiche pas encore publiée affiche Publier.
- **2026-12-09 · Écoute depuis la fiche, images par défaut, lecteur.**
  - la fiche d'un morceau prêt a un bouton Écouter sur sa pochette ; les admins peuvent écouter un morceau pas encore publié, les auditeurs toujours pas ;
  - images par défaut dessinées par DiceBear (CC0) : des ondes aux tons de la marque pour les pochettes et les artistes sans photo, un visage à l'encre pour chaque compte ;
  - catégories à la manière de Spotify, sans image à importer : une tuile de la teinte de la catégorie, son nom, et ses deux dernières pochettes inclinées dans le coin ; sur l'accueil, la recherche vide, la colonne de gauche et la page de la catégorie ;
  - lecteur : un bouton ferme la barre (la reprise est oubliée) ; un clic sur le haut-parleur, ou M, coupe le son et le remet au volume d'avant.
- **2026-12-09 · Phase 5 terminée.** Page Paroles ouverte depuis la fiche d'un morceau prêt ; paroles en direct dans le lecteur. Écarts au plan ci-dessus :
  - faster-whisper (MIT) remplace WhisperX, qui tire PyTorch (plusieurs Go) pour un calage au phonème dont on n'a pas besoin. Le service transcrit le morceau avec le temps de chaque mot, puis rapproche les mots entendus des lignes connues ; une ligne dont la moitié des mots n'a pas été entendue est « À vérifier » ;
  - le modèle « small » (environ 500 Mo) se télécharge sur le serveur au premier calage automatique, puis reste dans le volume `align-models` ; une chanson à la fois, sur 2 processeurs par défaut (`ALIGN_CPUS`) ;
  - trois façons de caler : automatiquement, en écoutant (« Ligne suivante » ou Espace au début de chaque ligne), ou ligne par ligne (« Caler ici », 0,1 s plus tôt ou plus tard) ;
  - les paroles défilent en direct seulement quand toutes les lignes sont calées ; sinon le lecteur montre le texte seul ;
  - la forme d'onde de la page Paroles est décodée dans le navigateur à partir de l'audio servi ;
  - un enregistrement pendant un calage automatique l'emporte : le worker ne garde son résultat que si les paroles n'ont pas changé ;
  - les repères comme [Refrain] sont retirés ; des paroles LRC collées gardent leurs temps ;
  - test E2E : caler trois lignes en écoutant, puis la ligne en cours suit la musique sur l'accueil, et toucher une ligne y saute. Le navigateur de test a une sortie audio muette : sans carte son, l'horloge du média reste à zéro ;
  - pas vérifié : le vrai calage automatique (modèle non téléchargé en local ; l'image `align` n'est construite que par la CI).
- **2026-12-09 · Phase 6 terminée.** Page Hors ligne, boutons Télécharger, appli installable, outils WebMCP de l'admin. Écarts au plan ci-dessus :
  - la liste des téléchargements est gardée dans `localStorage`, par compte, et pas dans IndexedDB : quelques centaines de lignes au plus, lues d'un coup ;
  - pas d'album (il n'y a pas de modèle d'album) : on télécharge le morceau qui joue, depuis le lecteur, ou toute une catégorie ou un artiste, depuis sa page ;
  - les paroles sont gardées aussi : le réseau d'abord, la copie gardée s'il manque ;
  - sans réseau, toute page renvoie vers Hors ligne, qui reste lisible ; une page d'erreur en français remplace celle du framework ;
  - les téléchargements sont effacés à la déconnexion, ou quand un autre compte se connecte sur l'appareil ;
  - le service worker n'est enregistré que dans l'appli construite : en développement, les pages changent à chaque enregistrement ;
  - les outils WebMCP (15, noms en anglais, descriptions en français) appellent les routes de l'admin ; ils sont écrits à la main plutôt que par le pont d'UI SDK, qui ne voit pas les boutons simples de l'admin. Aucun outil ne supprime : les suppressions restent dans la page ;
  - test E2E : télécharger le morceau qui joue, couper le réseau, retrouver la page Hors ligne et l'écouter. Les outils WebMCP sont vérifiés par des tests unitaires et dans le navigateur avec un `document.modelContext` simulé ;
  - pas vérifié : un vrai navigateur avec WebMCP, Safari et iOS, l'installation sur un téléphone.
- **2026-12-09 · Phase 7 terminée.** Page Découvrir : tendances de la semaine, huit genres et recherche, une colonne par plateforme ; entrée dans le menu (boussole) sur ordinateur et sur téléphone. Écarts et précisions :
  - le lecteur lit le flux directement chez la plateforme, sans passer par l'API : moins de code et pas de bande passante du serveur ; seule l'origine du site est transmise à la plateforme ;
  - une pochette qui ne se charge pas (nœud Audius en panne) laisse place à l'onde dessinée ;
  - une recherche dans Découvrir couvre tous les genres : le choix du genre se cache pendant qu'elle est active ;
  - le champ de recherche des listes passe dans `components/`, partagé par l'admin et Découvrir ;
  - vérifié dans le navigateur, de 390 à 1440 px : tendances, genre, recherche et lecture réelle d'un morceau Audius, sans débordement ;
  - pas vérifié : Jamendo en vrai (l'identifiant de test publié par Jamendo est suspendu ; il faut celui du propriétaire), ni les mots-clés de genre de Jamendo.
- **2026-12-09 · Retours sur la recherche, les images et les paroles.** Précisions sur la phase 7 :
  - une seule recherche, comme une application de musique : meilleur résultat, morceaux, artistes et catégories, avec des onglets ; la bibliothèque répond tout de suite, les plateformes ensuite, à la place réservée ;
  - classement : les morceaux originaux avant les remix, beats et reprises, puis les plus proches du texte tapé, puis les plus écoutés ; un meilleur résultat seulement quand le nom ou le titre commence par les mots tapés ;
  - les artistes des plateformes ont leur page (leurs morceaux les plus écoutés), gardée cinq minutes par l'API ;
  - le lecteur d'un morceau Audius passe désormais par une redirection de l'API, qui trouve l'adresse du fichier à l'avance (premiers morceaux des listes, ligne survolée, morceau suivant) : environ une seconde au lieu de deux à trois, sans que le fichier passe par le serveur ;
  - une pochette Audius en panne essaie ses copies sur les autres serveurs d'Audius avant l'onde dessinée ;
  - les catégories montrent une mosaïque de quatre pochettes, les genres deux pochettes réelles de la semaine ;
  - paroles : points d'attente pendant l'intro et les longues pauses, ligne chantée en clair, suivi qui se met en pause quand on fait défiler à la main ; aucune parole pour les morceaux des plateformes (Audius n'en fournit pas, LRCLIB n'en connaît aucune sur les tendances).
- **2026-12-09 · Phase 8 : bibliothèque seule, genres et couvertures.**
  - Découvrir est retiré : page, menu, recherche et lecture sur Audius et Jamendo, code de l'API, `JAMENDO_CLIENT_ID` (remplacé par `RECLIP_URL` et `RECLIP_API_KEY` pour la phase 9) ;
  - Admin · Genres : ajouter, renommer, supprimer, ordonner, choisir une image ; dix genres de départ (Pop, Rap, R&B, Afro, Électro, Rock, Jazz, Chill, Ambient, Classique) ;
  - Admin · Catégories : la même liste, avec une image par catégorie ; « Revenir aux pochettes » rend la mosaïque ;
  - images des catégories et des genres proposées par Deezer (images de genres puis de playlists), ou envoyées ;
  - fiche d'un morceau : un champ Genre, avec le genre lu dans le fichier en indice ; le worker reprend ce genre à l'import quand il existe ;
  - écoute : tuiles de genres dans Rechercher et à l'Accueil, une page par genre, onglet Genres dans les résultats ; « electro » trouve Électro ;
  - outils WebMCP pour les genres et les images des tuiles ;
  - vérifié dans le navigateur à 375 et 1440 px : recherche, page de genre, accueil, admin des genres (image Deezer choisie, ordre), fiche ; pas vérifié : un import réel d'un fichier portant une étiquette de genre (couvert par un test unitaire seulement).
- **2026-12-09 · Phase 9 : import par lien et images automatiques.**
  - Admin · Importer : un champ pour coller un lien ; l'API le fait lire par Reclip (`POST /probe`) et crée un morceau « en téléchargement » par titre (50 au plus pour un album ou une playlist) ; un lien déjà importé est ignoré, un lien en échec est retenté ;
  - tâche `fetch-link` du worker : Reclip télécharge en M4A avec les étiquettes et la pochette de la plateforme, le worker suit la progression, réserve la place sous le verrou du quota (désormais partagé dans `@ondify/db`), copie le fichier, repère les doublons, puis la conversion habituelle reprend ; « Annuler » arrête aussi le travail chez Reclip ;
  - à la fin, l'artiste est retrouvé par son nom ou créé, avec la photo Deezer d'un artiste au nom exactement identique (le plus suivi) ; licence « Tous droits réservés » ; publication immédiate ;
  - fiches : Deezer propose d'abord photos d'artistes (homonymes exacts) et pochettes d'albums, avant Wikidata et MusicBrainz ;
  - outil WebMCP `import_from_link` ;
  - vérifié : un import réel de bout en bout par Reclip (fichier libre de Wikimedia Commons), le refus d'un lien introuvable, le lien déjà importé, la photo Deezer d'un artiste créé, les propositions Deezer, l'écran à 375 et 1280 px ; pas vérifié : un album ou une playlist réels, l'annulation pendant un téléchargement, un lien Spotify, Deezer ou YouTube téléchargé en entier (seule leur lecture par Reclip a été essayée).
- **2026-12-09 · Phase 10 : admin, recherche, filtres et actions groupées.**
  - Bibliothèque : filtres genre, catégorie, « sans paroles », artiste (depuis sa fiche), tri (récents, titre, durée), état « Masqués » ; cases pour choisir les morceaux d'une page, puis rendre visibles, masquer, ranger dans une catégorie, donner ou retirer un genre, supprimer (avec confirmation) ; la barre d'actions reste en vue en haut de la liste ;
  - un morceau masqué garde sa fiche : « Rendre visibles » ne publie que les fiches qui ont une licence, et dit combien restent à remplir ;
  - Artistes : tri (nom, récents, le plus de morceaux) et « Sans photo » ; fiche artiste : lien vers ses morceaux dans la bibliothèque, état « Masqué » ;
  - Catégories et genres : recherche sans accents au-delà de 8 tuiles, lien « Morceaux » vers la bibliothèque filtrée ;
  - recherche sans accents (`unaccent`, colonnes `searchKey` tenues par déclencheur) pour l'admin et l'écoute ;
  - outils WebMCP : filtres et tri de `list_tracks` et `list_artists`, `update_tracks` (sans suppression) ;
  - vérifié dans le navigateur à 375 et 1280 px : filtres, choix, masquer puis rendre visibles, menu des genres, recherche « electro », lien genre → bibliothèque ; « Ranger dans… », une catégorie disparue et un morceau déjà supprimé essayés directement sur l'API ; pas vérifié : la barre collante sur une longue liste (4 morceaux en local), une vraie suppression groupée.
- **2026-12-09 · Phase 11 : titres likés et playlists.**
  - un cœur sur chaque ligne (au survol sur ordinateur, seulement s'il est plein sur téléphone), dans la barre de lecture, le mini-lecteur et le lecteur plein écran ; la liste « Titres likés » est toujours en tête de la bibliothèque ;
  - un menu « … » par morceau : aimer, ajouter à une playlist (ou à une nouvelle), retirer de cette playlist, monter ou descendre, voir l'artiste ; confirmations en bas de l'écran ;
  - playlists personnelles : créer (« + » de la bibliothèque), renommer, supprimer, lire, télécharger ; un morceau y figure une fois ; 200 playlists et 1 000 morceaux par playlist au plus ; celle d'un autre compte répond « introuvable » ;
  - l'ordre se change par « Monter » et « Descendre » : le glisser-déposer viendra si l'usage le demande ;
  - vérifié : les routes avec deux comptes (curl), et dans le navigateur à 375 et 1280 px : cœur, menu dans une liste et dans le lecteur plein écran, ajout (et « Déjà dans… »), monter, création, suppression, confirmations, pas de défilement horizontal ; pas vérifié : la limite de 200 playlists, un compte hors ligne au chargement (les cœurs restent vides jusqu'au retour du réseau).
- **2026-12-09 · Retours : écoute, lecteur et admin pensés pour des milliers d'éléments.**
  - écoute : la barre du haut reste en place (compte toujours à portée) sans champ de recherche ; « Rechercher » ouvre une page avec un grand champ central sur une image ; Explorer revient (genres, catégories et artistes, chacun avec « Tout voir ») ; la bibliothèque de la barre latérale montre les premiers éléments de chaque onglet et un lien « Tout afficher » vers sa page ; les onglets défilent sans barre ;
  - fondus aux bords coupés partout où l'on défile (onglets, rayons, bibliothèque, file « À suivre », menus de l'admin sur téléphone) ;
  - playlist : « Modifier » et « Supprimer » rangés dans un menu « ⋮ » en haut à droite de l'en-tête ;
  - lecteur : Espace lit ou met en pause sans refermer le lecteur plein écran ; un morceau de la file se glisse seulement de haut en bas, sans coupure ni barre ; le cœur de la barre devient « Enregistrer dans » (Titres likés et playlists, ou une nouvelle) ; la croix sort de la barre, dans une bulle au-dessus, visible au survol ;
  - admin · Bibliothèque : onglets d'état avec leur nombre, recherche, un bouton « Filtres » (genre, catégorie, artiste cherchés par le serveur, « sans paroles »), une ligne qui rappelle les filtres actifs, un menu « ⋮ » par morceau ; la barre groupée propose « Choisir les N morceaux » au-delà de la page ; « Ranger dans… » et « Donner un genre… » ouvrent une fenêtre avec un champ de recherche ;
  - fiches morceau et artiste : « Supprimer » devient une corbeille dans l'en-tête, avec confirmation ;
  - admin · Importer : choisir d'abord « Depuis un lien » ou « Depuis tes fichiers » ; imports récents par pages de 50 ;
  - admin · Catégories et Genres : un seul bouton « Nouvelle catégorie » ou « Nouveau genre » qui ouvre une fenêtre ; actions en icônes avec infobulle ; recherche et pages de 50 ;
  - admin · Équipe : seulement les administrateurs ; nouvelle page Auditeurs, cherchée et paginée ;
  - vérifié dans le navigateur à 375 et 1280 px : filtres, menu d'un morceau, fenêtre « Ranger », barre groupée, corbeille de la fiche, catégories, importer, équipe et auditeurs, bulle de fermeture au survol, Espace dans le lecteur plein écran, pas de défilement horizontal ; huit parcours E2E au vert ; pas vérifié : le glisser de la file sur une longue file (un seul morceau à suivre en local), les fondus dans Firefox, la pagination et « Choisir les N morceaux » sur des centaines de lignes, une vraie suppression groupée.
- **2026-12-09 · Retours : ambiance, playlists et artistes.**
  - les onglets de la bibliothèque ne bougent plus de haut en bas sous le pavé tactile : ils ne défilent que de gauche à droite (la rangée gardait quelques pixels de trop, et toute rangée qui défile de côté a désormais son axe vertical bloqué) ;
  - ambiance : en haut d'une playlist, d'une catégorie, d'un genre, d'un artiste et des titres likés, la couleur de l'image se fond dans la page, jusque sous la barre du haut et derrière la barre latérale, qui la laisse passer (plus de coupure verticale à son bord) ; une playlist ou une catégorie sans pochette prend un dégradé de sa teinte, « Titres likés » un dégradé Sable ;
  - pochettes : un morceau importé sans pochette reçoit celle de son album sur Deezer quand le titre et l'artiste correspondent exactement ;
  - playlist : un clic sur son nom (ou le crayon qui apparaît au survol) le renomme sur place, Entrée ou un clic ailleurs enregistre, Échap annule ; 60 caractères au plus ; « Modifier » et « Supprimer » restent dans le menu « ⋮ » ;
  - admin · Artistes : un bouton « Nouvel artiste » en haut à droite ouvre une fenêtre, comme pour les catégories et les genres ; la fiche d'un artiste montre la pochette de chaque morceau et leur nombre (les 50 premiers, la bibliothèque montre le reste) ;
  - admin · Importer : chaque ligne des imports récents montre la pochette du morceau ;
  - vérifié dans le navigateur à 1280 px : couleurs d'une pochette (playlist, catégorie IA), titres likés, renommage sur place (puis nom d'origine remis), Échap, onglets de la bibliothèque, page et fiche artiste, fenêtre « Nouvel artiste », pochettes des imports récents ; une vraie recherche Deezer pour « Move » d'Adam Port ; pas vérifié : un import réel qui reçoit une pochette Deezer, les couleurs dans Firefox et Safari.
- **2026-12-09 · Flèches de navigation et préparation de la mise en ligne.**
  - « Page précédente » restait éteinte après un rechargement, alors que le navigateur avait bien une page avant : le routeur ne connaît que les pages ouvertes depuis le dernier chargement. Les flèches lisent maintenant l'historique du navigateur (Navigation API, tous les navigateurs depuis janvier 2026), à travers les rechargements et seulement pour les pages d'Ondify ; elles s'appellent « Page précédente » et « Page suivante », pour ne plus porter le nom des boutons du lecteur ;
  - les flèches du clavier (reculer ou avancer de 5 s dans le morceau) marchaient déjà ;
  - `docs/deploiement.md` : le guide de mise en ligne ; pas vérifié : un démarrage des images de production, en local comme sur le serveur.
- **2026-12-09 · Sauvegardes automatiques.** Service `backup` (image `ondify-backup` : PostgreSQL 17, rclone et age), d'après la méthode déjà éprouvée en production sur un autre projet :
  - une sauvegarde par heure, validée, chiffrée pour une clé age, envoyée sur R2 avec son empreinte puis relue, et une copie par mois ; sans clé age, rien ne part du serveur ;
  - chaque jour, un essai de restauration dans une base à part (`ondify_restore_check`, tables et migrations comptées, puis supprimée) et une copie du bucket des morceaux et des images vers R2 (copie seule, jamais d'effacement) ;
  - le healthcheck échoue sans sauvegarde récente ou sans essai de moins de deux jours ; un signal de vie extérieur (healthchecks.io) est possible ;
  - une restauration refuse de tourner tant que l'API, le worker ou le web sont branchés, et garde l'état d'avant sur le serveur ;
  - vérifié : `bash deploy/backup/test.sh`, 18 contrôles sur un faux R2 (chiffrement, relecture, essai de restauration, fichier perdu puis remis, restauration, mauvaise clé, fichier falsifié, migration ratée), et une sauvegarde suivie d'un essai de restauration sur la vraie base de dev (17 tables, 10 migrations). Pas vérifié : un vrai bucket R2 avec son cycle de vie et son verrou, que le propriétaire crée.
- **2026-12-09 · Pochette des playlists et lecture aléatoire.**
  - le menu ⋮ d'une playlist propose « Changer la pochette » et « Supprimer » ; le nom ne se change plus que sur place (clic sur le nom ou sur le crayon), plus dans une fenêtre ;
  - la pochette se change aussi au survol (ou au toucher) de l'image : automatique (ses morceaux), une des huit teintes de la marque, ou une image envoyée (JPEG, PNG ou WebP, 10 Mo au plus, comptée dans le quota). Pas de service extérieur : le nom d'une playlist est personnel, et une recherche en ligne rendrait des images sans rapport ;
  - une image remplacée, ou dont la playlist est supprimée, est effacée du stockage ;
  - « Lecture aléatoire » à côté de « Tout lire », sur les playlists, les titres likés, les catégories, les genres et les artistes : un premier morceau au hasard, et le mode aléatoire reste allumé ;
  - vérifié dans le navigateur (903 et 375 px) : couleur, image envoyée, retour à « Automatique », menu, refus d'une couleur inconnue, d'un fichier qui n'est pas une image et d'une playlist d'un autre. Pas vu en capture : la fenêtre de choix (le panneau du navigateur était en arrière-plan), seulement mesurée dans la page ; « Lecture aléatoire » pas lancée dans le navigateur (un morceau était chargé dans le lecteur), sa file est couverte par les tests.
- **2026-12-09 · Import d'une playlist par lien, barre du haut aux couleurs de la page.**
  - le lien d'une playlist ou d'un album importe tous ses morceaux (50 au plus par lien, la limite de Reclip) et crée une playlist au nom de la source, dans son ordre, pour l'admin qui importe ; les morceaux déjà dans la bibliothèque y entrent aussi, sans être téléchargés de nouveau ; la playlist se remplit à mesure que les morceaux sont prêts ;
  - pochette : celle de la plateforme pour une playlist Spotify (oEmbed public, 300 px) ou Deezer (API publique, 1000 px), copiée dans le stockage et créditée ; un album ou une playlist YouTube garde la pochette automatique (ses morceaux) ; la pochette n'est copiée qu'à la création, donc recoller le lien ne touche pas à celle choisie depuis ;
  - le même lien recollé (même partagé autrement) complète la même playlist au lieu d'en créer une autre ; un morceau dont le téléchargement avait échoué est retenté et se place à la fin ; une liste vide ne crée pas de playlist ;
  - choix retenu : une playlist plutôt qu'une catégorie, parce qu'une liste a un ordre et qu'une catégorie n'en a pas ; la playlist se travaille comme les autres (nom, pochette, ordre, retrait), et chaque morceau dans Admin · Bibliothèque ;
  - barre du haut : en défilant, elle prend la couleur du haut de la page au lieu du noir, sur toute la largeur, derrière la barre latérale ; une fois « Tout lire » passé dessous, elle montre le nom de la collection et un bouton de lecture (le nom remplace le logo sur téléphone). Spotify fait de même ; son en-tête défile lui aussi, il ne reste pas fixe ;
  - vérifié : route éprouvée sur un second port de l'API avec un faux Reclip (liste de deux morceaux déjà importés : ordre, pochette Spotify créditée, lien recollé sans doublon et sans remettre la pochette après un retour à « Automatique », liste vide ; playlists d'essai supprimées ensuite) ; message de la page Importer vu dans le navigateur avec une réponse simulée ; barre vue à 903 et 375 px. Pas vérifié : un vrai import de playlist par Reclip (téléchargements réels), une playlist Deezer de bout en bout (seule sa réponse a été lue), Firefox et Safari pour la barre.
- **2026-12-09 · Partage des playlists, import par lien plus fluide, dégradé de la barre du haut.**
  - partage : « Partager avec tes proches » dans le menu ⋮ d'une playlist ; elle devient « Playlist partagée », visible de tous les membres (section « Partagées par tes proches » de l'Accueil, les plus récentes d'abord, 12 au plus, seulement celles qui ont un morceau écoutable) ; « Copier le lien » et « Ne plus partager » prennent sa place dans le menu ;
  - chez un proche : la page s'ouvre en lecture (nom et pochette fixes, pas de menu, pas de retrait ni de déplacement des morceaux), avec « Ajouter à ta bibliothèque » à côté de « Tout lire » ; elle rejoint alors sa barre latérale et sa bibliothèque (« Playlist · nom de l'auteur ») sans compter dans ses 200 playlists ; quand l'auteur arrête le partage ou la supprime, elle disparaît partout, et la repartager ne la remet pas chez ceux qui l'avaient ;
  - import par lien : le worker télécharge dans une file et convertit (ou cale les paroles) dans une autre, donc les morceaux prêts n'attendent plus la fin de toute la liste ; quand la plateforme demande une vérification ou trop de demandes arrivent, la file des liens se met en pause 1 min, puis le double à chaque nouvelle demande (16 min au plus) au lieu d'épuiser les cinq essais de chaque morceau en quelques minutes ; le morceau l'indique dans la liste d'import (« La plateforme demande une pause : nouvel essai automatique… ») ;
  - dégradé : la barre du haut restait remplie sur une page trop courte pour défiler, d'où une bande plus claire en haut du dégradé ; elle part maintenant de transparent et ne se remplit qu'en défilant ;
  - vérifié : partage, ajout et retrait de la bibliothèque, arrêt du partage (la ligne d'enregistrement disparaît) et refus de renommer, partager ou retirer un morceau d'une playlist d'un autre, avec deux comptes (curl et navigateur) ; les deux files du worker avec deux tâches sans effet ; la pause par un test unitaire. Pas vérifié : « Copier le lien » (presse-papiers indisponible dans le panneau en arrière-plan), une vraie pause de la plateforme, l'affichage sur téléphone de la page partagée (panneau en arrière-plan, seulement lue dans la page).
- **2026-12-10 · Import de playlist en catégorie, paroles et genres automatiques, balai, lecture qui suit le lecteur.**
  - une playlist ou un album collé dans Admin · Importer devient une **catégorie** de la bibliothèque (visible de tous), et non plus une playlist sur le compte de l'admin : l'import vient de l'admin, il range la bibliothèque. Le nom de la source (40 caractères au plus), sa pochette, et le même lien recollé complète la même catégorie ; une catégorie du même nom déjà créée à la main est complétée au lieu d'être doublée. La playlist déjà importée a été convertie : elle est devenue la catégorie « Japanes Music » (son nom actuel), avec ses 25 morceaux et sa pochette ;
  - complétion automatique, une tâche du worker (`complete-track`) après chaque conversion : paroles synchronisées depuis **LRCLIB** (même artiste, durée à 2 s près, paroles calées d'abord, sinon simples ; rien si rien ne correspond), genre et pochette depuis Deezer (titre et artiste identiques ; le genre de l'album, rapproché d'un genre existant, sinon créé à la fin de la liste). Rien de ce que l'admin a saisi n'est remplacé. Les morceaux déjà importés sont passés une fois : paroles pour 24 morceaux sur 30 (2 avant), genre pour 25 (3 avant), deux genres créés (« Films/Jeux vidéo », « Musique asiatique ») et « Dance » ;
  - balai dans « Imports récents » (seulement quand un import a échoué) : efface d'un coup tous les imports échoués, après confirmation ;
  - « Tout lire » suit le lecteur : « Pause » pendant qu'un morceau de la page joue, « Reprendre » en pause, « Tout lire » depuis une autre page ou quand la liste est finie (elle repart du début) ; même chose pour le bouton de la barre du haut ;
  - flèches ↑ et ↓ : le son monte ou baisse de 5 % (maintenues, elles continuent), entre silence et plein volume, comme ← et → avancent ou reculent dans le morceau ;
  - paroles : un artiste se reconnaît par un nom crédité entier (« Creepy Nuts, Ayase » contient Creepy Nuts), jamais par un bout de nom (« M » n'est pas « Ondify M ») ; les 24 paroles déjà ajoutées ont été revérifiées avec cette règle, toutes du bon artiste ;
  - l'onde du morceau en cours ondule pendant la lecture, s'arrête en pause, et reste immobile quand le système demande moins d'animations ;
  - vérifié : l'import d'une liste sur un second port de l'API avec un faux Reclip (nouvelle liste, même lien recollé avec ses paramètres de partage, même nom avec un autre lien, catégorie faite à la main qui reçoit le lien, liste vide ; catégories d'essai supprimées ensuite) ; le volume au clavier dans le navigateur (90 % puis retour à 100 %, sans dépasser) ; la conversion de la playlist en base, les 28 complétions (paroles calées lues en base), dans le navigateur le bouton Reprendre, Pause puis Reprendre avec l'onde qui démarre et s'arrête, « Tout lire » sur une autre page, le balai sur deux faux imports échoués (effacés, puis le balai disparaît) ; le lecteur du panneau remis ensuite dans son état. Pas vérifié : un vrai import de playlist par Reclip jusqu'à la catégorie, « Tout lire » après la fin d'une liste dans le navigateur (le panneau servait au propriétaire, la lecture aurait remplacé la sienne), l'onde vue en capture (panneau en arrière-plan, animation lue dans la page), cinq titres japonais sans genre (Deezer ne les trouve pas sous le même titre).
- **2026-12-10 · Doublons à l'import, sélection de plusieurs morceaux.**
  - doublons : ce qui existait est gardé (empreinte SHA-256 unique pour les envois et les liens, lien déjà importé d'une liste sauté) ; s'y ajoute le même enregistrement venu par un autre chemin, par exemple le même titre collé depuis Spotify puis YouTube, ou le fichier d'un morceau déjà venu par un lien : même titre, un artiste crédité en commun, durée à 2 s près. L'import s'arrête avant la conversion avec « Déjà dans la bibliothèque : … », et la catégorie collée avec lui reçoit le morceau déjà là. Deux fichiers envoyés à la main restent comparés à l'identique : deux prises d'un morceau IA partagent souvent leur titre ;
  - sélection dans toutes les listes de morceaux, sans rien de plus à l'écran tant qu'on ne s'en sert pas : Ctrl+clic, ou « Sélectionner » dans le menu ⋯ (tactile) ; les numéros deviennent des cases, Maj+clic coche une plage, Ctrl+A tout, Échap annule. Une barre au-dessus du lecteur ajoute la sélection à une playlist (ou à une nouvelle) ; sur sa propre playlist, elle la déplace vers une autre (ajout, puis retrait d'ici) ou la retire après confirmation. Les messages s'affichent au-dessus de la barre, et la fin de la page reste visible ;
  - l'API ajoute et retire par lots (`trackIds`), le menu d'un morceau passe par les mêmes routes ;
  - vérifié : la règle « même enregistrement » par des tests (autre durée, remix, homonyme, sans artiste) et par une vraie conversion (copie de Mirage avec un lien d'essai : arrêtée en un essai, la catégorie d'essai a reçu Mirage ; tout nettoyé) ; l'API par curl (création avec morceaux, ajout partiel, déjà présent, retrait, liste vide, morceau inconnu) ; dans le navigateur, sur des playlists d'essai supprimées ensuite : Ctrl+clic, clic, Maj+clic, « Sélectionner » du menu, Ctrl+A (et Ctrl+A dans le champ de recherche qui sélectionne bien le texte), Échap, ajout à une nouvelle playlist, déplacement, ajout partiel, retrait avec confirmation, sur ordinateur (900 px de large), à 375 et à 320 px. Pas vérifié : une vraie empreinte acoustique (Chromaprint, un téléchargement à autoriser) qui reconnaîtrait le même morceau sous un autre titre ; un vrai écran tactile ; une sélection de plusieurs centaines de morceaux.
- **2026-12-10 · Titres et noms trop longs : une ligne qui défile.**
  - un titre, un nom d'artiste ou de playlist ne passe plus à la ligne : trop long pour sa place, il finit par « … » ;
  - là où se montre le morceau en cours (barre de lecture, lecteur plein écran), il défile en boucle, lentement (32 px par seconde), avec une pause au début de chaque tour et un fondu aux bords ; le fondu de droite reste dans sa place, le bouton voisin n'est jamais recouvert ;
  - dans les listes (morceaux, bibliothèque, recherche, Accueil, hors ligne, « À suivre »), il défile seulement au survol de sa ligne à la souris, ou quand on l'atteint au clavier ; un toucher sur téléphone joue la ligne sans rien faire bouger ;
  - rien ne bouge quand le système demande moins d'animations : le texte complet s'affiche alors en infobulle ;
  - seulement pour la musique : titres de page, tuiles de genres et de catégories, menus et espace admin gardent leur présentation ;
  - vérifié dans le navigateur à 375 et 1280 px : barre de lecture et lecteur plein écran (titre trop long qui défile, nom d'artiste court qui reste fixe), une ligne de liste au survol puis au départ de la souris (retour à « … »), un toucher simulé (rien ne bouge), le mode « moins d'animations » simulé (rien ne bouge, infobulle). Pas vérifié : un vrai écran tactile, Safari et Firefox, « À suivre », les résultats de recherche et la barre latérale avec un nom trop long (aucun dans les données).
- **2026-12-10 · Fermer la barre de lecture en la glissant vers le bas.**
  - sur un écran tactile, la croix quitte la barre : on la ferme en la glissant vers le bas ; elle suit le doigt en s'estompant, puis descend et le lecteur se ferme si le geste va assez loin (les trois quarts de sa hauteur) ou s'il est vif ; sinon elle remonte. Un glissement de côté ou vers le haut ne fait rien, un simple appui ouvre toujours le lecteur plein écran, les curseurs gardent leur propre glissé ;
  - à la souris, la croix reste dans sa bulle au-dessus de la barre, au survol, à toutes les largeurs ; sur un écran tactile, elle reste lisible par les lecteurs d'écran et apparaît si un clavier l'atteint ;
  - vérifié dans le navigateur à 375 px avec des gestes au doigt simulés (petit glissement qui revient, glissement de côté, appui qui ouvre le lecteur, long glissement qui ferme, état du lecteur du propriétaire gardé), et à 900 px à la souris (bulle au survol). Pas vérifié : un vrai téléphone (iOS et Android), une tablette en paysage.
- **2026-12-10 · Pause de YouTube : dire pourquoi et jusqu'à quand, sans user les essais.**
  - le blocage venait de YouTube (« confirm you're not a bot ») sur le serveur de Reclip, qui y cherche le son des liens Spotify ; la file des liens se mettait bien en pause et a repris seule à 01 h 05 ;
  - chaque import par lien en attente dit maintenant « YouTube bloque un moment les téléchargements. Reprise vers 1 h 40. » (ou « La plateforme freine… » pour un excès de demandes), l'heure étant celle du navigateur ; les mots s'effacent dès qu'un téléchargement passe ;
  - la pause est inscrite dans la file (les tâches en attente repoussées à sa fin), elle survit donc à un redémarrage du worker ;
  - un refus de la plateforme ne compte plus dans les cinq essais d'un morceau : il n'abandonne qu'après un jour de blocage, avec « Les téléchargements sont restés bloqués plus d'un jour. Colle le lien à nouveau pour réessayer. » ;
  - vérifié : la limite d'un jour par un test ; sur un faux import par lien (supprimé ensuite), avec les vraies fonctions du worker : essai refusé non compté, file repoussée de 8 min, mot et heure de reprise dans Admin · Importer, mots effacés à la reprise, abandon après un jour avec son message. Pas vérifié : une vraie pause de YouTube de bout en bout (elle viendra d'elle-même au prochain blocage).
- **2026-12-10 · Mode immersion, à l'essai.**
  - un bouton « Immersion » en haut à droite du lecteur plein écran ouvre la musique en scène plein écran : deux rubans de fils lumineux entre deux vagues, sur un fond d'encre qui se replie lentement, aux couleurs de la pochette ;
  - la scène suit le son : les basses gonflent les vagues, les médiums les font onduler, les aigus allument une poussière, un temps fort les fait briller ; l'énergie du morceau sur quelques secondes règle l'allure. Chaque morceau courbe ses vagues à sa façon, et les couleurs glissent d'un morceau à l'autre ;
  - le son est lu sur une copie du flux (`captureStream`) : la lecture ne passe jamais par l'analyse. Safari et Firefox n'offrent pas cette copie : la scène y respire seule, plus calme quand la musique s'arrête ;
  - titre, artiste, précédent, lecture, suivant, quitter et plein écran (F) s'effacent après trois secondes sans geste, avec le pointeur ; Espace, les flèches et M marchent, Échap revient au lecteur ; « moins d'animations » donne une dérive lente sans éclat ;
  - tout tient dans `apps/web/src/features/immersion` : pour le retirer, supprimer ce dossier et la ligne `<Immersion>` du lecteur plein écran ;
  - vérifié dans le navigateur à 375 et 900 px : ouverture, couleurs d'une pochette puis d'une autre au morceau suivant, analyse du son avant et après le changement de morceau, Espace, Échap, L et Q sans effet, commandes qui s'effacent, cas sans copie du flux. Pas vérifié : le mouvement à pleine cadence (le panneau de test tourne au ralenti), un vrai téléphone, Safari et Firefox, le plein écran.
- **2026-12-10 · Immersion : six scènes, choisies selon le morceau, dessinées à part.**
  - six scènes au lieu d'une : les fils (les rubans de la v1), les crêtes (le spectre des trois dernières secondes en lignes de relief), l'anneau (un cercle qui vibre et laisse des échos), l'aurore (des rideaux de lumière), l'encre (des volutes qui se replient) et les étoiles (un vol à travers un champ d'étoiles, jamais avec « moins d'animations ») ;
  - chaque nouveau morceau reçoit sa scène après six secondes d'écoute, selon son énergie (calme : aurore, encre, fils ; vif : anneau, crêtes, étoiles), jamais la même que la précédente ; un long morceau change de scène toutes les deux minutes et demie ; T ou le bouton « Changer de scène » passe à la suivante, qui tient jusqu'au morceau suivant. Les scènes se fondent l'une dans l'autre en 1,6 s ;
  - le son est lu en 64 bandes réparties comme l'oreille les entend (40 Hz à 16 kHz), et gardé trois secondes pour les scènes qui ont une mémoire (crêtes, échos de l'anneau) ;
  - le dessin se fait hors de la page (OffscreenCanvas dans un worker) : une page chargée ne fait pas saccader la scène, ni l'inverse ; sans cette possibilité, sur la page ; sans WebGL2, la pochette floutée. Les programmes des scènes se construisent côte à côte, seule la première est attendue (mesuré ici : 0,1 s pour une scène, 0,6 s pour les six) ; la résolution baisse seule si les images arrivent en retard ;
  - plein écran réparé : le navigateur le refusait à la fenêtre de l'immersion, déjà affichée au-dessus de la page ; il est demandé à son contenu ;
  - sources : le hachage PCG de Jarzynski et Olano (2020) et le bruit lu dans une texture, techniques publiques ; aucune scène reprise d'une bibliothèque ; Butterchurn (MilkDrop) écarté : style psychédélique, poids, droits des préréglages flous ; WebGPU écarté : WebGL2 suffit et marche partout où la v1 marchait ;
  - vérifié : dans le panneau (les six scènes, T, couleurs au morceau suivant, fermeture) et dans Chromium sans écran (chaque scène, plein écran accordé avec l'immersion ouverte, dessin sur la page sans worker, pochette sans WebGL2), `bun run build` (worker de 17 Ko, autonome). Pas vérifié : le mouvement à pleine cadence sur une vraie carte graphique en continu, un vrai téléphone, Safari et Firefox, 375 px en portrait pour les nouvelles scènes.
- **2026-12-10 · Immersion : cinq scènes avec Three.js, belles aussi sans musique.**
  - gardées et retravaillées : les vagues (la v1) et le métal liquide, plus net et éclairé comme un studio, qui garde ses reflets quand la musique s'arrête ;
  - nouvelles : des coussins en peluche qui montent en apesanteur en tournant, des ballons et des formes brillantes (anneau, gélule, cube arrondi, sphère), et une neige à toutes les profondeurs, les flocons proches flous ; chaque temps fort fait un éclat de particules aux couleurs de la pochette dans la neige, une petite poussée aux coussins et aux ballons ;
  - retirées : les crêtes, l'anneau, l'aurore et les étoiles, trop lourdes ou ratées sans musique ; la pluie écartée (impossible à caler sur le rythme) ;
  - règle : la scène vit seule, la musique l'anime. Calme : métal, coussins, vagues ; vif : vagues, neige, ballons ;
  - Three.js (MIT) n'est chargé qu'à l'ouverture de l'immersion, dans le worker de dessin : 578 Ko, 145 Ko compressés (21 Mo dans `node_modules`). Chaque scène est compilée à côté avant d'arriver, et l'on passe de l'une à l'autre par un fondu au noir de 1,6 s ; les 64 bandes du spectre, devenues inutiles, sont retirées ;
  - vérifié dans Chromium sans écran (rendu logiciel) : les cinq scènes avec et sans musique, le plein écran, le dessin sur la page sans worker, la pochette floutée sans WebGL2, 375 px en portrait (champ de vue élargi pour les coussins) ; `bun run build` et `bun run check`. Pas vérifié : le mouvement à pleine cadence sur une vraie carte graphique, un vrai téléphone, Safari et Firefox.
- **2026-12-10 · Immersion : la fourrure à la place des coussins, les formes sans ballons.**
  - fourrure : un tissu poilu vu d'en haut, qui roule en longues ondulations. Les basses les creusent, les médiums font passer un souffle dans les poils, les aigus font frémir les pointes, et chaque temps fort envoie un anneau qui soulève le tissu et peigne les poils vers l'extérieur ; sans musique, elle respire doucement. Dessinée en 28 couches (une par tranche de poil), en une seule passe ;
  - formes : les ballons sont retirés (leur nœud faisait un cône collé à la sphère) ; restent les anneaux, gélules, cubes arrondis et sphères ;
  - vérifié dans Chromium sans écran : la fourrure avec et sans musique, à 1280 px et à 375 px en portrait, les formes. Pas vérifié : l'anneau d'un temps fort (le son est coupé pendant les essais), la cadence de la fourrure sur un vrai téléphone.
- **2026-12-10 · Immersion : une fourrure fluide, qui ondule au vent.**
  - mouvement : des rafales traversent la fourrure en longues bandes, comme le vent sur un champ, la couchent à leur passage et y font rouler un reflet. La musique est suivie avec retard et relâchée lentement : les basses creusent la houle, les médiums renforcent le vent, les aigus font briller le reflet, et un temps fort envoie un anneau doux. Plus de frémissement rapide des pointes, plus d'à-coup sur chaque temps : ce mouvement par saccades reste celui de la neige ;
  - cadence : 13 images par seconde avant, 60 après, sur une carte graphique d'ordinateur portable (Intel UHD 620). 12 couches au lieu de 28, dessinées l'une sur l'autre sans test de profondeur, à 70 % de la résolution des autres scènes ;
  - vérifié dans Chromium sur cette carte : la cadence, l'aspect à 1536 px, 1280 px et 375 px en portrait, sur la page et dans le worker. Pas vérifié : l'anneau d'un temps fort (le son est coupé pendant les essais), un vrai téléphone, Safari et Firefox.
- **2026-12-10 · Immersion : la scène reste d'une ouverture à l'autre.**
  - rouverte sur le même morceau, l'immersion reprend la scène qui était à l'écran, y compris celle choisie avec T ; sur un autre morceau, cette scène reste quelques secondes puis laisse place à celle du morceau, comme quand le morceau change pendant l'immersion. La toute première ouverture tire une scène au hasard ;
  - le souvenir dure le temps de la page : un rechargement repart d'une scène au hasard ;
  - vérifié dans Chromium : fermer puis rouvrir sur le même morceau, puis sur le suivant.
- **2026-12-10 · Immersion : les formes se heurtent au lieu de se traverser.**
  - chaque forme est remplie de quelques boules invisibles (une chaîne autour d'un anneau, une rangée le long d'une gélule, le centre et les coins d'un cube) : deux formes qui se touchent rebondissent, la plus légère repoussée plus loin, et le choc les fait tourner un peu. Une petite forme peut passer dans le trou d'un anneau. Après un choc, chacune reprend doucement sa dérive ;
  - les formes se déplacent désormais dans l'espace réel de la scène, ramenées doucement dans le champ si un choc les en écarte ;
  - vérifié : deux essais unitaires du contact, quatre minutes de scène simulée sans aucun chevauchement restant, 60 images par seconde sur la carte d'un portable, l'aspect à 1536 px et à 375 px en portrait. Pas vérifié : un vrai téléphone, Safari et Firefox.
- **2026-12-10 · Audit de la codebase : les cinq constats prioritaires corrigés.**
  - se déconnecter sans réseau n'efface plus les téléchargements : tant que le serveur n'a pas fermé la session, un message le dit et rien ne bouge ;
  - retirer l'accès d'un membre annule aussi les liens qu'il a créés et ceux qui ouvrent son compte ; un nouveau lien de mot de passe annule le précédent ;
  - hors envoi d'un fichier (import, image), l'API refuse d'emblée une requête de plus de 1 Mo, avant de la lire ;
  - un morceau devient « prêt » et reçoit sa tâche de complétion dans la même écriture ; une conversion relancée après un arrêt termine ce qui restait (fichier d'origine, description d'un lien) ;
  - des paroles dans une écriture que le calage ne sait pas comparer (japonais, coréen, arabe) ne reçoivent plus de minutage inventé : le calage s'arrête et la fiche propose de caler à l'oreille ;
  - vérifié : les essais unitaires, les parcours de bout en bout des comptes et de l'import (dont un nouveau : l'admin écarté ne garde aucun lien), la limite sur l'API en marche, la déconnexion coupée dans Chromium, la reprise d'une conversion sur la base d'essai. Pas vérifié : le service de calage en marche avec un vrai morceau japonais, et la limite derrière le serveur de production.
- **2026-12-10 · Audit de la codebase : les constats 6 à 18 corrigés.**
  - une API qui ne répond pas n'est plus prise pour « pas connecté » ni pour une bibliothèque vide : la page le dit et propose de réessayer ;
  - un téléchargement coupé ne reste plus bloqué : « Reprendre le téléchargement » le relance, et une pochette manquante ne fait plus échouer un morceau ;
  - la recherche trouve « Cœur » en tapant « coeur », ne renvoie rien pour des symboles seuls, et classe avant de couper la liste ;
  - supprimer « toute la liste » est refusé si la liste a changé depuis son affichage ; un morceau dont les fichiers n'ont pas pu être effacés reste à supprimer, au lieu de laisser des fichiers orphelins ;
  - un clip vidéo MP4 ne garde plus que son audio ;
  - dans l'admin, Retour quitte la liste après une recherche tapée, au lieu de défaire les lettres une à une ;
  - déploiement : aucune image n'est publiée si les contrôles échouent ; le service de sauvegarde passe « unhealthy » quand la copie du stockage prend du retard ; restaurer charge la sauvegarde dans une base neuve qui ne remplace l'ancienne qu'une fois complète ;
  - essais ajoutés : toutes les routes de l'API refusent un visiteur sans session, la décision après un téléchargement raté, le dernier essai d'une tâche du worker ; code mort retiré et copies fusionnées (création de playlist, champ de recherche, paramètres d'adresse) ;
  - vérifié : les essais unitaires, les neuf parcours de bout en bout, l'essai complet de l'image de sauvegarde (21 contrôles), et dans Chromium la recherche, un téléchargement coupé puis repris et le Retour de l'admin. Pas vérifié : les flux GitHub avant l'envoi (ils ne tournent que sur GitHub), un vrai clip MP4 converti de bout en bout, et la page d'erreur avec l'API réellement arrêtée.
- **2026-12-10 · Audit de la codebase : les deux derniers constats (19 et 20).**
  - après une déconnexion, le compte suivant sur le même appareil ne garde plus le volume du précédent : le son repart au niveau affiché ;
  - immersion : chaque scène a sa propre finesse de dessin ; une scène lourde qui a dû la baisser ne rend plus les suivantes floues, et la retrouve à son retour ;
  - vérifié : les essais unitaires (dont un nouveau sur la finesse par scène), et dans Chromium le volume d'un compte à l'autre sans recharger la page et cinq scènes d'affilée. Pas vérifié : l'immersion sur un vrai téléphone lent.
- **2026-12-10 · Préparatifs de déploiement : dépôt public.**
  - le dépôt GitHub passe en public à la demande du propriétaire, après une relecture de tout l'historique (aucun secret, aucun fichier d'environnement réel) ; sans licence, le code reste tous droits réservés ;
  - le serveur n'a plus besoin de jeton GitHub pour tirer les images, une fois les cinq paquets passés en public ;
  - modèle de production : les valeurs d'exemple de Reclip sont vides, sans quoi un champ de lien en panne apparaîtrait ;
  - essai complet de la production en local, avec les images publiées de `main` et des valeurs d'essai : migrations et bucket au démarrage, lien du premier compte, compte propriétaire, import d'un WAV converti en AAC, lecture du son, pages d'admin, sauvegarde puis restauration avec retour du titre abîmé ; tout a été supprimé ensuite ;
  - corrigé grâce à cet essai : le service de sauvegarde attend que l'API ait passé les migrations (sinon sa première sauvegarde était vide et son premier test de restauration échouait, « unhealthy » pendant une heure après chaque installation) ; le README cite l'image `backup` ;
  - à savoir : le serveur web ne connaît l'adresse du visiteur que par le proxy HTTPS (Caddy, Traefik), qui l'ajoute toujours ; sans proxy, tous les visiteurs partageraient la même limite de demandes ;
  - pas vérifié : le serveur réel, son proxy HTTPS et le calage des paroles (le modèle de 500 Mo n'a pas été téléchargé).
- **2026-12-10 · Déploiement sur Dokploy, à `ondify.obaxel.com`.**
  - Compose prêt pour Dokploy : `web` n'a plus de port sur le serveur (le Traefik de Dokploy le joint sur son réseau, domaine sur `web`, port 3000) ; RustFS passe sur `127.0.0.1:9310` et `9311`, pour ne pas heurter un autre projet du serveur ; chaque déploiement retire les images de GHCR, donc `VERSION=main` suit la dernière publication ;
  - `deploy/.env.prod` rempli hors du dépôt (secrets générés, Reclip repris de l'environnement local), à coller dans l'onglet Environment ; la copie R2 des sauvegardes reste vide jusqu'à ce que le propriétaire crée le bucket, le jeton et la clé age ;
  - guide et README réécrits pour Dokploy : création du service, domaine, premier compte par les journaux, commandes dans le terminal du conteneur `backup`, mise à jour après le run « Release images », restauration ;
  - premier déploiement : le web joignait le conteneur `api` d'un autre projet, sur le réseau partagé où Dokploy le place pour son domaine ; l'API d'Ondify y est maintenant joint sous le nom `ondify-api` ;
  - pas vérifié avant ce déploiement : le DNS et le certificat Let's Encrypt.
- **2026-12-10 · Paquets Ondify : déplacer le catalogue d'un serveur à l'autre.**
  - `bun run package:export` écrit le catalogue (morceaux prêts, artistes, catégories, genres, images) et ses fichiers dans un `.ondify` ; les comptes, playlists, titres likés et l'historique restent sur place ;
  - Admin · Paquets (propriétaire seulement) lit le paquet dans le navigateur, vérifie le quota, envoie chaque fichier à part puis ajoute le catalogue en une transaction ; un second import n'ajoute rien ;
  - vérifié sur la base et le bucket de test : 39 morceaux, 29 artistes, 70 images, paroles, pochettes et genres identiques au local, puis la page dans Edge à 1280 et 390 px ;
  - pas vérifié : l'import sur la production (au propriétaire, une fois la nouvelle version déployée).
  - suite le même jour : bouton « Exporter le catalogue » sur Admin · Paquets (paquet envoyé en flux, sans fichier temporaire), trois essais par fichier et « Réessayer » après un envoi arrêté ; vérifié sur la pile de test : le paquet téléchargé (312 Mo) se réimporte en entier (39 morceaux, 29 artistes, 70 images).
- **2026-12-11 · Import par le lien d'un artiste.** Reclip ne prend que les morceaux, albums et playlists : Ondify lit lui-même la page publique d'un artiste Spotify, Deezer ou Apple Music et en tire ses 10 titres les plus écoutés, que Reclip télécharge ensuite un par un ; aucune catégorie n'est créée, les titres se rangent sur la fiche de l'artiste. Vérifié : les trois plateformes renvoient 10 titres pour un même artiste, test de lecture de la page Spotify. Pas vérifié : un import complet par ce chemin (pas d'import réel pour tester).
- **2026-12-11 · Phase 13, appli Android écrite et installée ; reste la vérification sur le téléphone.** L'écoute du web dans `apps/mobile` (guide : `docs/mobile.md`), sans aucune entrée d'administration, quel que soit le rôle. Écarts au plan ci-dessus :
  - l'API accepte la session en jeton (`Authorization: Bearer`) et un ticket signé de 12 h, seulement pour lire le son et les images (le lecteur et les images du téléphone n'envoient pas d'en-tête), avec son test ;
  - icônes Phosphor du web recopiées en chemins SVG par `tools/icons.mjs` ; pochettes par défaut en dégradé de la teinte (pas de DiceBear), couleur d'ambiance tirée de la teinte et non des pixels de la pochette ;
  - pas encore dans l'appli : immersion, titres qui défilent, glisser pour fermer le mini-lecteur, glisser-déposer dans la file (boutons Monter et Descendre à la place), « Copier le lien », lecteur gardé d'un lancement à l'autre, bandeau hors ligne ;
  - APK signé avec la clé de débogage d'Android (installation à la main, pas de Play Store) ;
  - `exact test` sans cible plante sous Windows dans la construction web d'Exact (débordement de pile) : les tests se lancent sur le téléphone (`test android`) ;
  - pas vérifié : les écrans, le son, l'écran verrouillé et le hors ligne sur le téléphone, resté verrouillé pendant la construction.
- **2026-12-11 · Pochettes du catalogue sur la connexion.** Les trois carrés de couleur des écrans de connexion (web et appli) montrent les pochettes des trois derniers morceaux publiés, par une route ouverte sans session (`/api/showcase/0` à `2`) qui ne sert que ces images, jamais un titre ni une playlist ; la couleur reste dessous tant qu'il manque une pochette. Vérifié sur le web à 390 px ; sur le téléphone, avec le reste de l'appli.
- **2026-12-11 · Appli Android, retours du propriétaire sur le téléphone.** Champs, boutons et menus repris du web avec des styles partagés (`parts.contract` : UI SDK ne tourne que dans un navigateur) ; titres coupés par « … », plus aucun défilement de côté ; bloc « En cours » à deux boutons ronds ; visages Toon Head (DiceBear, CC BY 4.0) dessinés par l'API (`/api/faces/:id`) pour le web et l'appli ; tiroirs à la hauteur de leur contenu, au-dessus des boutons du téléphone, fermés en les tirant vers le bas ; lecteur qui monte, se ferme au geste et garde la place des barres du téléphone ; barre de progression qui suit le doigt ; léger fondu à l'appui au lieu de la vague d'Android (gardée sur lecture/pause) ; touche Retour qui ferme d'abord un tiroir ou le lecteur. En dev, l'audio passe par un tunnel `https` vers un relais qui ne sert que l'audio (`tools/audio-relay.mjs`, `docs/mobile.md`). Vérifié sur le téléphone : tiroirs du compte, d'un morceau, d'une playlist et du lecteur, glisser et coup de doigt, touche Retour, lecteur, barre de progression, lecture. Pas vérifié : l'APK de production sur le téléphone, le hors ligne, l'écran verrouillé.
- **2026-12-11 · Appli Android : paroles en plein écran, mode ambiance, barre d'état, fluidité.** Les paroles s'ouvrent sur tout l'écran depuis leur panneau, la ligne chantée reste au milieu, avec la lecture et la position en bas. Le mode ambiance, absent parce que celui du web tourne sur WebGL dans le navigateur, est redessiné en shaders WGSL (`@exact/shader`) : vagues, métal liquide et neige aux couleurs du morceau ; une scène par morceau, gardée quand on ferme et rouvre ; le téléphone n'entend pas le son, la scène respire donc pendant la lecture. Une bande de la couleur du fond garde chaque écran sous la barre d'état. Le temps de lecture ne redessine plus toute l'appli quatre fois par seconde hors du lecteur, et les essais se font sur une construction optimisée (`--release`), la construction ordinaire saccadant au défilement. Exact refuse sous Windows le paquet de shaders (chemins comparés avec `/`) : contourné le temps de la construction, sans garder de changement dans Exact. Aussi : plus de barre de défilement visible ; sur une fiche, une barre à la couleur de la fiche, avec son nom, apparaît derrière la flèche de retour dès que la pochette passe ; la création d'une playlist prend tout l'écran (grand champ centré), le clavier reste ouvert. Vérifié sur le téléphone : bande sous la barre d'état (accueil, bibliothèque, fiches), barres de défilement, barre de la fiche, création de playlist (annulée, rien créé). Pas vérifié sur le téléphone : les paroles en plein écran et le mode ambiance (le propriétaire écoutait), la fluidité ressentie.
- **2026-12-11 · Transitions douces, réseau absent, téléchargements sans confusion (web et appli).** Les paroles en plein écran redescendent en glissant, et leurs lignes glissent sur une courbe lente (0,7 s) au lieu du défilement d'Android (0,3 s) ; le mode ambiance apparaît et disparaît en fondu, et passe d'une scène ou d'un morceau à l'autre par un fondu au noir. Sans réseau, une bande « Pas de réseau » rappelle que les morceaux téléchargés se lisent toujours, avec un lien vers Hors ligne (web et appli). Un morceau téléchargé porte une flèche pleine dans un rond, plus la coche des titres likés, et le retirer de l'appareil demande confirmation (web et appli). Vérifié : `bun run check`, parcours E2E hors ligne, bande du web à 390 et 1280 px.
- **2026-12-11 · Appli Android : pochettes hors ligne, paroles et ambiance sans à-coups, renommage au crayon.** Un morceau téléchargé garde sa pochette partout dans le lecteur, même lancé depuis une fiche en ligne puis privé de réseau (le lecteur prend la copie de l'appareil). Le petit panneau de paroles sous le lecteur glisse comme le plein écran, avec un fondu en haut et en bas ; ses lignes sont mesurées sur une copie invisible hors de la zone qui défile, où Android cessait de les mesurer passé une quinzaine de lignes. Les trois scènes d'ambiance tiennent dans un seul shader (`assets/ambient/scenes.wgsl`) : changer de scène ou de morceau ne recrée plus le canevas, l'animation ne marque plus d'arrêt après le fondu. Sur mobile, le nom d'une playlist ne se modifie plus en le touchant : son auteur a un crayon qui ouvre l'écran de création, pré-rempli, avec « Enregistrer » (le web garde le clic sur le nom). Les trois pochettes de la connexion se chevauchent comme sur le web. Vérifié sur le téléphone : pochette dans le lecteur serveur coupé, enchaînement des scènes filmé (fondu puis animation continue), renommage aller-retour, panneau de paroles. Pas vérifié sur le téléphone : l'écran de connexion (il faudrait se déconnecter).
- **2026-12-11 · Appli Android : barre de lecture sans recul, les cinq ambiances, enchaînement des morceaux.** Après un appui ou un glissé sur la barre, le lecteur annonce encore un instant l'ancienne position : la barre y revenait puis repartait. Elle garde maintenant la position choisie jusqu'à ce que le lecteur l'ait rejointe (2,5 s au plus), dans le lecteur comme dans les paroles en plein écran. La fourrure et les formes du web rejoignent les vagues, le métal liquide et la neige dans le shader de l'appli ; les formes se repoussent couloir par couloir, sans listes parcourues en boucle ni hasard en nombres entiers, deux calculs que la puce graphique du téléphone fait mal (15 images par seconde avant). À la fin d'un morceau, le suivant se lance : le lecteur signale une pause juste avant la fin, comme un navigateur, et l'appli la prenait au mot. Vérifié sur le téléphone, en vidéo image par image : appui et glissé sans aucun recul, petit panneau de paroles qui suit jusqu'à la fin du morceau et glisse à chaque ligne, cinq ambiances affichées, toutes entre 28 et 30 images par seconde pendant la lecture (formes 15 avant, fourrure 24), morceau suivant lancé seul à la fin du précédent. `bun run check`.
- **2026-12-11 · Appli Android 1.0.0, production à jour.** Production redéployée (commit `451b226`, sept conteneurs sains) : elle sert maintenant les routes de l'appli (jeton du téléphone, liens signés, pochettes de la connexion, visages). L'APK de production joint `https://ondify.obaxel.com`, signé par une clé propre à Ondify gardée hors du dépôt (`docs/mobile.md`, « Partager l'appli ») ; installé sur le téléphone du propriétaire à la place de la version de dev. Vérifié : signature, version, adresse du serveur dans l'APK et absence de celle de dev, conteneurs sains, `/api/showcase/0` en production. Pas vérifié : la connexion dans l'appli de production (le propriétaire s'y connecte lui-même). Reste au propriétaire : la copie hors serveur des sauvegardes (bucket R2, jeton, clé age), qui ne sont aujourd'hui que sur le serveur.
- **2026-12-11 · Appli Android : écoute en arrière-plan, réseau, défilement.** La musique continue écran éteint et passe au morceau suivant quand l'appli est cachée (vérifié sur le téléphone, écran éteint, sur plusieurs fins de morceau). Hors réseau, la bande « Pas de réseau » s'affiche d'elle-même (le serveur est interrogé, Exact ne dit rien du réseau sur Android), et seuls les morceaux téléchargés se lancent, se téléchargent ou s'enchaînent : un morceau non téléchargé ne se télécharge plus hors ligne. Les écrans défilent entre 57 et 60 images par seconde (mesuré sur le téléphone). Les noms longs des catégories tiennent sur deux lignes, coupés par « … ». L'appli de dev comme celle de production joint le serveur en ligne : plus de tunnel. Pas vérifié sur le téléphone : la lecture hors ligne bloquée sur un morceau non téléchargé (il faut le mode avion, activé par le propriétaire).
- **2026-12-11 · Sélection « Recommandé par Ondify » et morceaux réservés à l'équipe.** Une catégorie fixe, « Recommandé par Ondify », s'ouvre en tête de l'accueil (web et appli, en cartes) : l'admin la remplit comme toute catégorie, sans pouvoir la renommer ni la supprimer (migration `picks_category`). Un morceau non publié est maintenant « Réservé à l'équipe » (l'ancien « Masqué ») : les admins le voient et l'écoutent dans l'espace d'écoute, avec une petite icône d'équipe sur le web, et les auditeurs ne le voient nulle part (accueil, recherche, fiches, son refusé). Vérifié en local : accueil et icône en admin, filtre « Équipe » de la bibliothèque, catégorie verrouillée ; en auditeur, morceau absent de l'accueil, de la recherche et de la fiche artiste, son refusé ; test de la règle de visibilité. Pas fait : l'icône d'équipe dans l'appli (l'appli garde ses morceaux téléchargés dans un format qu'un champ de plus casserait).
- **2026-12-12 · Appli Android : sans mode ambiance, notification complète, lecteur qui glisse.** Le mode ambiance quitte l'appli (il reste sur le web). La notification de lecture a précédent, lecture/pause et suivant, l'artiste, la pochette et le symbole d'Ondify (Exact n'y met que lecture et pause : `tools/android-media-controls.mjs` complète son code Android le temps du build ; le symbole demande une icône `monochrome` carrée, sinon Exact l'ignore sans rien dire). Le lecteur plein écran attend tout construit sous l'écran : un toucher le fait glisser, le doigt le fait défiler dans sa propre zone, que l'aimant du téléphone repose ouvert ou fermé. Mesuré sur le téléphone (1.0.1, build 9) : le glisser au doigt à 59 images par seconde (10 à 15 avant), ouverture et fermeture au toucher à 60 images par seconde après deux images plus lentes (33 ms chacune) ; précédent et suivant depuis la notification, en lecture et en pause. Pas réglé : lecteur ouvert sur un onglet sans page dessous, la touche Retour du téléphone quitte l'appli au lieu de fermer le lecteur (déjà le cas avant).
- **2026-12-12 · Appli Android : lecteur comme dans la 1.0, en gardant le glisser, et reprise de la lecture.** Le défilement dans le lecteur suit à nouveau l'élan du doigt : plus d'aimant (`scroll-snap`), qu'Android remplaçait par une glissade de 600 ms au plus ; tiré vers le bas depuis son haut, le lecteur suit toujours le doigt, se ferme lâché bas ou lancé, sinon remonte. Il s'ouvre collé en haut, la barre d'état déjà à sa couleur : la zone qui défile prenait la barre d'état comme marge en plus de la sienne (lecteur 36 dp plus bas qu'avant, « Paroles » sous le bord de l'écran), elle la refuse maintenant. Son contenu défile de nouveau sur un dégradé fixe. Reprise : le morceau en cours, sa file, sa source et sa position sont gardés sur le téléphone (`app:/data/player/last.json`, un seul compte) ; rouverte, l'appli le remet en pause là où il était. Mesuré sur le téléphone (1.0.1, build 11) : défilement du contenu entre 52 et 60 images par seconde, lancer vers le haut arrêté net en haut sans fermer, fermeture au glissé (56) et au coup de doigt (60), aucune image à barre d'état sombre (filmé) ; reprise après arrêt forcé et après mise à jour, Lecture repart de la position gardée. Reste : un à-coup de 65 ms au départ de la remontée après un glissé partiel, et l'étirement d'Android au bout du contenu, natif sur tout écran qui défile.
- **2026-12-12 · La houle partout, notifications de nouveautés, paroles au doigt, barre de lecture précise.** Le symbole « La houle » (piste 09 du dépôt de marque) remplace le « õ » seul : favicons, icônes du site et de l'appli, écran de lancement, petite icône des notifications (la mer seule, blanche). Android 12 teint lui-même cette icône dans la carte de lecture et n'en met pas dans la barre d'état pendant une lecture : la couleur de l'appli n'y change rien. Nouveautés : `/api/news` dit ce qui est arrivé depuis une date (7 jours au plus, morceaux réservés à l'équipe compris pour l'équipe seulement), l'appli Android le demande à chaque réveil périodique (30 minutes environ) et pose au plus deux notifications, morceaux et catégories ; réglage dans la feuille du compte, autorisation demandée à la connexion sur Android 13 et plus. Paroles : le petit panneau et le plein écran défilent au doigt dans les deux sens, sans entraîner le lecteur, puis reviennent seuls sur la ligne chantée après 3 s. Barre de lecture : elle ne réécrit plus sa valeur pendant le glissé et l'appli fige le temps tant que le pouce est posé ; les deux temps changent ensemble à la seconde. Bande de la barre d'état : le même dégradé que le lecteur, coupé à sa hauteur. Son interrompu : un vocal ou un appel met la musique en pause, elle reprend seule ensuite (Exact lâchait le son pour de bon à la moindre interruption). Vérifié sur le téléphone (build 12) : couleur de la bande égale à celle du lecteur ligne par ligne, au repos et défilé ; paroles tirées vers le haut et vers le bas puis revenues ; barre de lecture tenue au doigt (pouce sous le doigt, temps qui suit, aucun recul au lâcher, appui simple) ; notification avec la houle. Pas encore vu sur le téléphone (build 14, installé) : une notification de nouveautés (un réveil ne se force pas, il faut une publication après le premier) et la reprise après un vocal.
