# Déployer Ondify sur Dokploy

Guide pas à pas pour un serveur où Dokploy tourne déjà. Les images sont publiées sur GHCR à chaque
push sur `main` et le dépôt est public : Dokploy lit `deploy/compose.yaml` sur GitHub, tire les
images et sert l'appli en HTTPS avec son Traefik. Rien à installer sur le serveur.

## Ce qu'il faut avant de commencer

- les cinq images publiques sur GHCR (`ondify-api`, `-web`, `-worker`, `-align`, `-backup`) : une
  fois, sur `https://github.com/users/Joyboy-dy/packages/container/package/ondify-<nom>` ›
  Package settings › Change visibility › Public ;
- un enregistrement DNS `A` pour le sous-domaine (`ondify.obaxel.com`) vers l'adresse IP du
  serveur. **Chez Cloudflare, le laisser en « DNS only » (nuage gris)** : le proxy gratuit de
  Cloudflare refuse les envois de plus de 100 Mo, et un import peut aller à 2 Go ;
- le fichier `deploy/.env.prod`, rempli (il n'est jamais commité). À partir de
  `.env.production.example` : un `openssl rand -hex 32` différent pour chaque secret, `APP_URL`
  sans `/` à la fin, `SUPER_ADMIN_EMAIL` l'adresse du compte propriétaire, `RECLIP_*` vides pour
  cacher l'import par lien. En garder une copie dans un gestionnaire de mots de passe : sans
  `POSTGRES_PASSWORD` et les clés RustFS, les données restent sur le disque mais l'appli ne les
  ouvre plus.

La production suit les versions publiées, pas chaque push sur `main` : le Compose prend les images
`1`, c'est-à-dire la dernière étiquette `v1.x.y`. Publier une version depuis le PC
(`git tag v1.0.1 && git push origin v1.0.1` : images `1.0.1`, `1.0`, `1` et `latest` en 15 min
environ), puis **Deploy**. Pour figer une version précise (revenir en arrière), ajouter
`VERSION=1.0.0` dans l'onglet Environment ; `VERSION=main` suit au contraire chaque push.

## 1. Créer le service

Dans le projet Dokploy : Create Service › **Compose**, nom `ondify`.

- **General** › Provider GitHub (ou Git avec `https://github.com/Joyboy-dy/ondify.git`), branche
  `main`, Compose Path `./deploy/compose.yaml`, type Docker Compose. Laisser Autodeploy coupé : un
  push publie les images 15 min plus tard, un déploiement immédiat prendrait encore les anciennes.
- **Environment** : coller le contenu de `deploy/.env.prod`, puis Save.
- **Domains** › Add Domain : host `ondify.obaxel.com`, path `/`, service `web`, port `3000`,
  HTTPS activé avec Let's Encrypt.

## 2. Déployer

Bouton **Deploy**. Le premier tire environ 850 Mo d'images. L'API applique les migrations et crée
le bucket au démarrage ; dans l'onglet Monitoring ou `docker ps`, tout doit être « running » ou
« healthy ». Le service `backup` passe « healthy » après sa première sauvegarde et son premier test
de restauration (quelques minutes), et repasse « unhealthy » si l'un d'eux prend du retard.

Rien d'autre n'est ouvert : seul Traefik reçoit le public, et RustFS n'écoute que sur
`127.0.0.1:9310` (et sa console sur `9311`) pour le serveur lui-même.

## 3. Créer le compte propriétaire

Onglet **Logs**, conteneur `api` : chercher « Aucun compte ». Le lien affiché crée le compte de
`SUPER_ADMIN_EMAIL`. Il sert une seule fois et dure 24 h ; un redémarrage de l'API en affiche un
nouveau tant que le compte n'existe pas.

Le premier calage des paroles télécharge le modèle de transcription (environ 500 Mo) : il prend
quelques minutes de plus.

## Commandes sur le serveur

Les commandes de sauvegarde se lancent dans Dokploy › service › **Docker Terminal**, conteneur
`…-backup-1`, shell `/bin/sh` : `ondify-backup once`, `list`, `verify`. Pour le reste, en SSH, un
raccourci vers le Compose de Dokploy (`<app>` est l'« App Name » du service, sous son titre) :

```bash
alias dc='docker compose -p <app> -f /etc/dokploy/compose/<app>/code/deploy/compose.yaml'
dc ps
```

Dokploy écrit l'onglet Environment dans le fichier `.env` à côté de ce Compose : `dc` le lit tout
seul.

## Mettre à jour

Poser l'étiquette de la nouvelle version, attendre la fin du run « Release images » sur GitHub
(Actions), puis :

1. Docker Terminal du `backup` : `ondify-backup once` (une sauvegarde juste avant les migrations) ;
2. **Deploy** : chaque image est retirée de GHCR (`pull_policy: always`).

Les migrations passent toutes seules ; une conversion en cours reprend après le redémarrage.

## Déplacer le catalogue d'un serveur à un autre

Un paquet Ondify (`.ondify`) contient les morceaux, artistes, catégories, genres et leurs images,
avec leurs fichiers. Les comptes, les playlists, les titres likés et l'historique des imports n'y
sont pas.

1. Sur le serveur de départ, connecté en propriétaire : Admin · Paquets, « Exporter le catalogue ».
   En local, `bun run package:export` fait la même chose et écrit le paquet à la racine du dépôt,
   ignoré par git. Un export régulier sert aussi de copie manuelle du catalogue.
2. Sur le serveur d'arrivée, connecté en propriétaire : Admin · Paquets, puis déposer le fichier.
   La page envoie les fichiers un par un (chacun passe la limite d'un proxy), puis ajoute le
   catalogue en une seule fois. Un fichier qui échoue est renvoyé trois fois ; si l'envoi s'arrête quand même,
   « Réessayer » reprend là où il s'est arrêté : ce qui est déjà envoyé reste.
3. Les morceaux déjà présents (même fichier) sont ignorés ; un artiste, une catégorie ou un genre
   du même nom est repris tel quel, et reçoit seulement l'image qui lui manque.

## Sauvegardes

Le service `backup` tourne tout seul :

- toutes les heures, une sauvegarde de la base, relue avant d'être gardée (7 jours sur le serveur,
  et toujours les 24 dernières) ;
- chaque jour, un test de restauration dans une base à part, effacée ensuite ;
- une fois R2 réglé, chaque sauvegarde part chiffrée sur R2 et y est relue, et le stockage des
  morceaux et des images y est copié chaque jour (copie seule : un morceau supprimé par erreur y
  reste).

Sans R2, tout reste sur le serveur : une panne du disque emporterait aussi les sauvegardes.

### Régler la copie sur R2 (une fois)

1. **Bucket** : Cloudflare › R2 › Créer un compartiment › `ondify-backups`, localisation
   automatique, classe Standard, **sans domaine public**.
2. **Cycle de vie** (bucket › Paramètres › Règles de cycle de vie) :

   | Préfixe | Action |
   | --- | --- |
   | `postgres/dumps/` | Supprimer après 35 jours |
   | `postgres/monthly/` | Supprimer après 400 jours |
   | (tout le bucket) | Abandonner les téléversements incomplets après 7 jours |

   Aucune règle sur `objects/` : c'est la copie des morceaux, gardée sans limite.

3. **Verrou** (bucket › Paramètres › Règles de verrouillage) : préfixe `postgres/`, 30 jours. Même
   avec la clé volée, personne n'efface les sauvegardes récentes.
4. **Jeton** (R2 › Gérer les jetons d'API) : « Lecture et écriture d'objets », limité au seul
   bucket `ondify-backups`. Copier l'ID de clé et la clé secrète (affichée une seule fois), et
   l'adresse `https://<compte>.r2.cloudflarestorage.com`.
5. **Clé de chiffrement**, sur le PC : `winget install FiloSottile.age`, rouvrir le terminal, puis
   `age-keygen`. La ligne `# public key: age1…` va dans `.env.prod` ; la ligne
   `AGE-SECRET-KEY-…` va **seulement** dans le gestionnaire de mots de passe : sans elle, les
   sauvegardes de R2 sont illisibles, et avec elle seule, personne ne peut rien en faire.
6. Dans l'onglet Environment (et dans `deploy/.env.prod`), remplir `ONDIFY_BACKUP_S3_BUCKET`,
   `ONDIFY_BACKUP_S3_ENDPOINT`, `ONDIFY_BACKUP_S3_ACCESS_KEY_ID`,
   `ONDIFY_BACKUP_S3_SECRET_ACCESS_KEY` et `ONDIFY_BACKUP_AGE_RECIPIENT`, puis **Deploy**.
7. Facultatif, conseillé : un contrôle sur healthchecks.io (période 1 h, délai 1 h) dans
   `ONDIFY_BACKUP_HEARTBEAT_URL`. Il prévient par e-mail si les sauvegardes s'arrêtent, même si
   le serveur entier est tombé.

Vérifier, dans le Docker Terminal du `backup` : `ondify-backup once`, puis `ondify-backup list`
(des fichiers `.age` dans `postgres/dumps/`) et `ondify-backup verify` (« test de restauration
OK »). Dans le tableau de bord R2, « 0 B » juste après est un retard d'affichage.

Coût : R2 offre 10 Go par mois, puis environ 0,015 $ par Go et par mois. La copie du stockage pèse
autant que la bibliothèque ; les sauvegardes de la base, quelques Mo.

### Restaurer

Sur le même serveur, depuis une sauvegarde locale :

```bash
dc exec backup ls -1t /backups | head   # choisir le fichier, par sa date (UTC)
dc stop api worker web
dc exec backup ondify-backup restore ondify-20261209T120000Z.dump
dc up -d
```

L'état d'avant est gardé dans `/backups/before-restore-….dump`. La restauration refuse de partir
tant que l'appli est connectée à la base. La sauvegarde est d'abord chargée dans une base neuve,
qui ne remplace l'ancienne qu'une fois complète : si le chargement échoue, rien n'a changé. Au
redémarrage, l'API rejoue les migrations plus récentes que la sauvegarde.

Sur un nouveau serveur (ou si le disque est perdu) : créer le service comme aux étapes 1 et 2
avec le **même** `.env.prod` (l'appli démarre vide), puis en SSH, `dc stop api worker web` et :

```bash
read -rs KEY   # coller la clé privée age (AGE-SECRET-KEY-…), puis Entrée
printf '%s\n' "$KEY" | dc run --rm -T backup fetch latest; unset KEY
dc run --rm backup restore <nom affiché par la commande précédente>
dc run --rm backup restore-files   # remet les morceaux et les images
dc up -d
```

Changer de serveur sans rien perdre : sur l'ancien, `dc stop api worker web`, puis
`dc exec backup ondify-backup once` et `dc exec backup ondify-backup mirror` ; ensuite, le
nouveau serveur comme ci-dessus, puis le DNS vers sa nouvelle adresse.
