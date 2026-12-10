# Déployer Ondify sur le serveur

Guide pas à pas pour un KVM Hostinger (Ubuntu). Les images sont déjà publiées sur GHCR à chaque
push sur `main` : sur le serveur, il ne faut que `deploy/compose.yaml`, un fichier `.env.prod` et un
proxy HTTPS. Le dépôt n'a pas besoin d'y être cloné.

## Ce qu'il faut avant de commencer

- le serveur, avec Docker et Docker Compose (l'image « Ubuntu avec Docker » de Hostinger les a) ;
- un domaine ou un sous-domaine, par exemple `musique.mondomaine.com`, avec un enregistrement `A`
  vers l'adresse IP du serveur. **Chez Cloudflare, laisser ce domaine en « DNS only » (nuage gris)** :
  le proxy gratuit de Cloudflare refuse les envois de plus de 100 Mo, et un import peut aller à 2 Go ;
- un jeton GitHub qui ne fait que lire les images (elles sont privées) : GitHub › Settings ›
  Developer settings › Personal access tokens (classic), case `read:packages` seule ;
- l'adresse e-mail du compte propriétaire.

## 1. Choisir la version

`VERSION=latest` suit les versions publiées : la première se crée en posant une étiquette, depuis
le PC.

```bash
git tag v1.0.0 && git push origin v1.0.0   # les images 1.0.0 et latest sortent en 15 min environ
```

Sans étiquette, mettre `VERSION=main` dans `.env.prod` : le serveur suit alors le dernier push.

## 2. Préparer le dossier sur le serveur

```bash
ssh root@<ip-du-serveur>
mkdir -p /opt/ondify && cd /opt/ondify
# depuis le PC : scp deploy/compose.yaml .env.production.example root@<ip>:/opt/ondify/
cp .env.production.example .env.prod && chmod 600 .env.prod
openssl rand -hex 32   # à lancer une fois par secret, et à coller dans .env.prod
```

À remplir dans `.env.prod` :

| Variable | Valeur |
| --- | --- |
| `IMAGE_PREFIX` | `ghcr.io/joyboy-dy/ondify` (en minuscules) |
| `APP_URL` | `https://musique.mondomaine.com`, sans `/` à la fin |
| `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `RUSTFS_ACCESS_KEY`, `RUSTFS_SECRET_KEY` | un `openssl rand -hex 32` différent pour chacun |
| `SUPER_ADMIN_EMAIL` | l'adresse du compte propriétaire |
| `RECLIP_URL`, `RECLIP_API_KEY` | l'adresse de Reclip et sa clé, ou vides pour cacher l'import par lien |
| `ONDIFY_BACKUP_*` | la copie des sauvegardes sur R2 : voir « Sauvegardes », plus bas |

Garder une copie de `.env.prod` dans un gestionnaire de mots de passe : sans `POSTGRES_PASSWORD` et
les clés RustFS, les données restent sur le disque mais l'appli ne les ouvre plus.

## 3. Démarrer

```bash
echo <jeton-github> | docker login ghcr.io -u <compte-github> --password-stdin
# Raccourci pour la suite (à mettre dans ~/.bashrc pour le garder) :
alias dc='docker compose -f /opt/ondify/compose.yaml --env-file /opt/ondify/.env.prod'
dc up -d
dc ps   # tout doit être « running » ou « healthy »
```

L'API applique les migrations de la base et crée le bucket au premier démarrage. L'appli répond
alors sur `http://127.0.0.1:3000`, depuis le serveur seulement. Le service `backup` passe
« healthy » après sa première sauvegarde, son premier test de restauration et, si la copie hors
serveur est réglée, sa première copie du stockage (quelques minutes, plus si la bibliothèque est
grosse). Il repasse « unhealthy » si l'un des trois prend du retard.

## 4. Ouvrir l'appli au public en HTTPS

S'il n'y a encore aucun proxy sur le serveur, Caddy obtient et renouvelle le certificat tout seul :

```bash
apt install -y caddy
printf 'musique.mondomaine.com {\n  reverse_proxy 127.0.0.1:3000\n}\n' > /etc/caddy/Caddyfile
systemctl reload caddy
```

Si un proxy tourne déjà (Nginx, Traefik, Dokploy…), le faire pointer vers `127.0.0.1:3000`. Avec
Nginx, ajouter `client_max_body_size 2100m;`, sinon les gros imports sont refusés.

Pare-feu (hPanel › VPS › Pare-feu, ou `ufw`) : n'ouvrir que 22, 80 et 443. Les autres services
restent internes, par construction.

## 5. Créer le compte propriétaire

```bash
dc logs api | grep -A1 "Aucun compte"
```

Le lien affiché crée le compte de `SUPER_ADMIN_EMAIL`. Il sert une seule fois et dure 24 h ; un
redémarrage de l'API en affiche un nouveau tant que le compte n'existe pas.

Le premier calage des paroles télécharge le modèle de transcription (environ 500 Mo) : il prend
quelques minutes de plus.

## Mettre à jour

```bash
dc exec backup ondify-backup once   # une sauvegarde juste avant les migrations
dc pull && dc up -d
```

Les migrations passent toutes seules ; une conversion en cours reprend après le redémarrage.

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
6. Dans `.env.prod`, remplir `ONDIFY_BACKUP_S3_BUCKET`, `ONDIFY_BACKUP_S3_ENDPOINT`,
   `ONDIFY_BACKUP_S3_ACCESS_KEY_ID`, `ONDIFY_BACKUP_S3_SECRET_ACCESS_KEY` et
   `ONDIFY_BACKUP_AGE_RECIPIENT`, puis `dc up -d`.
7. Facultatif, conseillé : un contrôle sur healthchecks.io (période 1 h, délai 1 h) dans
   `ONDIFY_BACKUP_HEARTBEAT_URL`. Il prévient par e-mail si les sauvegardes s'arrêtent, même si
   le serveur entier est tombé.

Vérifier : `dc exec backup ondify-backup once`, puis `dc exec backup ondify-backup list` (des
fichiers `.age` dans `postgres/dumps/`) et `dc exec backup ondify-backup verify` (« test de
restauration OK »). Dans le tableau de bord R2, « 0 B » juste après est un retard d'affichage.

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

Sur un nouveau serveur (ou si le disque est perdu) : refaire les étapes 2 et 3 avec le **même**
`.env.prod`, mais lancer seulement `dc up -d postgres rustfs`, puis :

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
