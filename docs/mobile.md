# Application Android

L'appli d'écoute vit dans `apps/mobile`, écrite avec [Exact](https://exact.expo.dev/). Pourquoi ce
choix : `docs/decisions/0002-mobile.md`. Elle n'a aucune partie d'administration.

## Prérequis

- Une copie d'Exact hors du dépôt, liée par `apps/mobile/.exact/checkout`
  (`bun exact.mjs --help` la crée ; `EXACT=<copie>` la remplace).
- Bun 1.4.2, celui qu'Exact demande : `export BUN="$HOME/.bun-1.4.2/bin/bun.exe"`, puis
  `"$BUN" exact.mjs …` depuis `apps/mobile`.
- Les outils Android : `"$BUN" .exact/checkout/scripts/exact.mjs setup --check --platform android`
  dit ce qui manque.
- Le téléphone branché en mode débogage, déverrouillé pour les essais pilotés.

## Essayer contre le serveur de dev

1. `bun run dev` à la racine (API sur le port 3191).
2. `apps/mobile/.env.local` contient `API_BASE_URL=http://127.0.0.1:3191`.
3. `adb reverse tcp:3191 tcp:3191` : le téléphone joint l'API de l'ordinateur.
4. `"$BUN" exact.mjs android` construit et installe l'APK, ou `"$BUN" exact.mjs dev --android`
   pour recharger l'appli à chaque enregistrement.
5. Se connecter avec un compte de seed (`auditeur@ondify.test`).

Le lecteur d'Android refuse les adresses en `http://`. Pour écouter en dev, les morceaux passent
par un tunnel en `https://` vers un petit relais qui ne laisse passer que l'audio, avec son ticket :
la connexion, la bibliothèque et les comptes restent sur l'ordinateur.

1. `bun tools/audio-relay.mjs` (relais sur le port 3192).
2. `ngrok http 3192`, puis l'adresse donnée dans `.env.local` : `AUDIO_BASE_URL=https://….ngrok-free.dev`.
3. Reconstruire l'APK. Sans `AUDIO_BASE_URL`, l'audio vient de `API_BASE_URL`, comme en production.

Pour juger la fluidité, construire avec `--release` (`"$BUN" exact.mjs android --release`, avec
`.env.local` en place) : la construction ordinaire n'est pas optimisée et saccade au défilement.

Le mode ambiance du web tourne dans le navigateur (WebGL, Three.js). L'appli dessine les siennes
avec `@exact/shader` : les cinq scènes du web en WGSL dans un seul shader (`assets/ambient/scenes.wgsl` :
vagues, métal liquide, neige, fourrure, formes), aux couleurs du morceau. Changer de scène change une valeur du shader :
le canevas n'est jamais recréé, donc l'animation ne repart pas de zéro. Le téléphone n'entend pas ce qu'il joue (Exact ne mesure que le micro),
donc la scène respire doucement pendant la lecture au lieu de suivre le son. La puce graphique du
téléphone (Mali) est lente avec les listes indexées dans une boucle et le hasard en nombres entiers :
les formes y tombaient à 15 images par seconde, d'où des variables par couloir et un hasard en
nombres flottants. Mesurer une scène sur le téléphone : filmer l'écran (`adb shell screenrecord`)
et compter les images qui changent.

L'interface reprend celle du web avec les éléments natifs d'Exact : UI SDK est une bibliothèque
pour le navigateur (React), elle ne tourne pas dans l'appli. Les styles partagés (`Field`,
`Filled`, `Outlined`, `MenuRow`) sont dans `parts.contract`.

## Construire l'APK de production

Sans `.env.local` (le renommer le temps de la construction), l'appli joint
`https://ondify.obaxel.com` :

```bash
EXACT_VERSION=1.0.0 EXACT_BUILD_NUMBER=1 EXACT_UPDATE_TRUST=production \
  "$BUN" exact.mjs android --release --no-install --json
```

L'APK sort dans `target/android/app/outputs/apk/release/app-release.apk`. Sans clé, il est signé
avec la clé de débogage d'Android : il s'installe à la main (`adb install -r <apk>`), pas sur le
Play Store. Pour signer avec sa propre clé, gardée hors du dépôt, donner les quatre variables
`EXACT_KEYSTORE`, `EXACT_KEYSTORE_PASSWORD`, `EXACT_KEY_ALIAS` et `EXACT_KEY_PASSWORD`. Changer
de clé oblige à désinstaller l'appli une fois.

La clé de l'appli distribuée est sur l'ordinateur du propriétaire, dans `~/.ondify-android/`
(`ondify-release.jks`, et ses quatre variables dans `signing.env`) : `set -a;
. ~/.ondify-android/signing.env; set +a` avant la construction. En garder une copie à part (gestionnaire
de mots de passe) : sans elle, une mise à jour ne s'installe plus par-dessus et chacun doit
désinstaller l'appli.

## Partager l'appli

- Envoyer le fichier APK. Sur le téléphone, l'ouvrir et autoriser l'installation depuis cette
  source ; Play Protect peut avertir d'une appli inconnue (« Installer quand même »).
- Chaque personne a besoin d'une invitation (Admin, page Auditeurs) : elle crée son compte
  par le lien, sur le web, puis se connecte dans l'appli.
- Pas d'iPhone : sur iPhone, le site s'utilise dans le navigateur.
- Mise à jour : reconstruire avec la même clé, `EXACT_VERSION` et `EXACT_BUILD_NUMBER` augmentés,
  puis renvoyer le fichier ; il s'installe par-dessus sans rien perdre.

## Fichiers

- `app.contract` : l'appli (routes, lecteur, feuilles, état) ; `pages.contract` les écrans,
  `player.contract` le lecteur, `parts.contract` les pièces communes.
- `app.ts` : les données (API, session gardée dans un secret du téléphone, téléchargements).
- `icons.contract` : les icônes Phosphor du web, générées par
  `node tools/icons.mjs <@phosphor-icons/react>/dist/defs icons.contract`.
- `app.forma` : les couleurs de la marque ; `assets/` : icône, symbole, police Manrope.
- `app.test.contract` : les tests (`"$BUN" exact.mjs test android`).
