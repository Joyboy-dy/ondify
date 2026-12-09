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

Garder une copie de `.env.prod` dans un gestionnaire de mots de passe : sans `POSTGRES_PASSWORD` et
les clés RustFS, les données restent sur le disque mais l'appli ne les ouvre plus.

## 3. Démarrer

```bash
echo <jeton-github> | docker login ghcr.io -u <compte-github> --password-stdin
docker compose -f compose.yaml --env-file .env.prod up -d
docker compose -f compose.yaml --env-file .env.prod ps   # tout doit être « running » ou « healthy »
```

L'API applique les migrations de la base et crée le bucket au premier démarrage. L'appli répond
alors sur `http://127.0.0.1:3000`, depuis le serveur seulement.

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
docker compose -f compose.yaml --env-file .env.prod logs api | grep -A1 "Aucun compte"
```

Le lien affiché crée le compte de `SUPER_ADMIN_EMAIL`. Il sert une seule fois et dure 24 h ; un
redémarrage de l'API en affiche un nouveau tant que le compte n'existe pas.

## Mettre à jour

```bash
cd /opt/ondify
docker compose -f compose.yaml --env-file .env.prod pull
docker compose -f compose.yaml --env-file .env.prod up -d
```

Les migrations passent toutes seules ; une conversion en cours reprend après le redémarrage.

## Pas encore en place

- **Sauvegardes** : la base et les morceaux ne sont copiés nulle part en dehors du serveur. Le
  passage sur R2 décrit dans le `README.md` fait une copie à la main ; une sauvegarde
  automatique, avec un essai de restauration, reste à mettre en place.
- Le premier calage des paroles télécharge le modèle de transcription (environ 500 Mo).
