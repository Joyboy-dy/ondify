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

## Essayer sur le téléphone

Toutes les constructions parlent au serveur en ligne (`https://ondify.obaxel.com`) : pas d'adresse
à changer entre un essai et la version à partager, et on se connecte avec son vrai compte.

1. Charger la clé de signature (plus bas) et construire en `--release`, signé comme la version
   partagée : `adb install -r` remplace alors l'appli sans effacer la session ni les téléchargements.
   Une construction de dev porte une autre signature : Android refuse de l'installer par-dessus,
   et la désinstallation efface tout.
2. `"$BUN" exact.mjs android --release --no-install`, puis `adb install -r` de l'APK.

Seule exception : essayer une route de l'API pas encore déployée. `apps/mobile/.env.local` reçoit
alors `API_BASE_URL=http://127.0.0.1:3191` (`bun run dev` à la racine, puis
`adb reverse tcp:3191 tcp:3191`) ; le lecteur d'Android refuse l'audio en `http://`, donc rien ne
se joue. Supprimer `.env.local` ensuite.

La construction de dev n'est pas optimisée et saccade au défilement : la fluidité se juge sur
une construction `--release`.

## Ce que l'appli fait d'elle-même

- **Réseau.** Exact ne dit rien du réseau sur Android (`onLine` reste vrai en mode avion) :
  l'appli demande `/api/health` au serveur toutes les 12 s tant qu'elle est affichée, toutes les
  4 s quand il ne répond plus, et un morceau qui ne charge pas faute de réseau compte aussi. Sans
  réponse : bande « Pas de réseau », morceaux non téléchargés grisés, lecture et téléchargement
  limités à ce qui est sur le téléphone.
- **Arrière-plan.** Android libère le lecteur dès qu'un morceau finit quand l'appli est cachée,
  avant qu'elle ait pu donner le suivant : cachée, elle passe donc au suivant une demi-seconde
  avant la fin. « Répéter le morceau » passe par la boucle du lecteur.
- **Son interrompu.** Un vocal WhatsApp, un appel ou une autre appli qui prend le son un moment
  met la musique en pause, puis elle reprend seule à la fin. Exact lâchait le son à
  la moindre interruption, si bien qu'Android ne disait jamais qu'elle était finie :
  `tools/android-media-controls.mjs` le garde pendant une interruption passagère. Une appli qui
  prend le son pour de bon (une autre musique) arrête Ondify sans reprise.
- **Défilement.** Une page qui défile glisse sans être redessinée tant qu'aucun calque ne
  l'entoure (animation restée posée, opacité ou transformation sur un parent). Sinon chaque image
  attend le moteur : 30 images par seconde au lieu de 60. L'animation d'entrée d'un écran est donc
  retirée dès qu'elle a joué.
- **Lecteur plein écran.** Il est construit dès qu'un morceau est chargé et attend sous l'écran,
  non dessiné (`visibility`). Un toucher (mini-barre, flèche) le fait glisser : une translation, que
  le téléphone dessine sans recalculer l'écran. Le doigt, lui, fait défiler une seule zone, posée sous
  un vide transparent de la hauteur de l'écran : tirée vers le bas depuis son haut, la feuille suit le
  doigt (59 images par seconde mesurées) ; lâchée bas ou lancée vers le bas, elle glisse hors de
  l'écran, sinon elle remonte (elle saute en haut sous une translation aussi longue que la chute, qui
  s'efface en 260 ms). Pas d'aimant (`scroll-snap`) : sur Android il remplace l'élan du doigt par une
  glissade de 600 ms au plus, et le contenu défilait mal rythmé. Une fois le contenu défilé et posé,
  le vide est retiré (position réécrite dans la même image) : un lancer vers le haut s'arrête en haut
  au lieu de filer dans le vide. La place de la feuille s'écrit par `scrollTop`. La zone touche le
  haut et le bas de l'écran : Exact lui donne alors les barres du téléphone comme marge intérieure,
  qui s'ajoutait à celle de la feuille (lecteur une barre d'état plus bas que dans la 1.0, barre
  d'état noire avec `scrollIntoView`) ; elle la refuse (`-exact-safe-area-ignore="container"`).
  Changer sa hauteur à chaque image recalculait
  tout l'écran (10 à 15 images par seconde au doigt), et `scrollIntoView(…, behavior="smooth")`
  plafonne à 30. Au toucher, l'ouverture et la fermeture
  commencent par deux images plus lentes (33 ms chacune, le temps qu'Exact recalcule l'écran), puis
  tournent à 60 images par seconde. Feuille en haut, son contenu défile sur un dégradé fixe, sous une
  bande de sa couleur qui couvre la barre d'état, comme dans la 1.0 ; tirée vers le bas, elle prend son
  propre dégradé, qui la suit. Chaque décision (vide retiré ou remis, retour en haut) dit elle-même
  que la feuille est en haut : attendre l'événement de défilement suivant laissait la barre d'état
  noire une ou deux images, ou redessinait le lecteur pendant qu'il remonte (une image de 84 ms).
  Ces fonds sont en position absolue : le contenu doit être positionné aussi
  (`position="relative"`), sinon le fond se peint par-dessus, comme en CSS.
- **Reprise.** Le morceau en cours, sa file, sa source et sa position sont gardés dans
  `app:/data/player/last.json`, pour un seul compte : à chaque changement, quand l'appli passe en
  arrière-plan, et toutes les 15 s pendant la lecture. Au lancement, l'appli lit ce fichier avant
  d'y écrire quoi que ce soit, puis remet le morceau en pause là où il était. Arrêter la lecture
  (mini-barre tirée vers le bas) ou se déconnecter l'efface.
- **Notification de lecture.** Exact ne montre que lecture et pause. `tools/android-media-controls.mjs`
  ajoute précédent et suivant, l'artiste et l'album au code Android d'Exact le temps du build :
  `apply` avant, `revert` après (voir plus bas). La petite icône (la mer de la houle) vient de
  l'icône `monochrome` d'`app.json`, qui doit être carrée : Exact ignore sans rien dire une image
  qui ne l'est pas (d'où `ondify-app-icon-monochrome-432.png`, le fichier officiel du thème
  Android). Exact en retire la marge et la cale dans les 22 dp de la notification. Android 12 la
  teint lui-même dans la carte de lecture (couleur tirée du fond d'écran, `setColor` n'y change
  rien) et ne met pas d'icône de lecture dans la barre d'état : c'est le système, pas l'appli.
- **Nouveautés.** Android réveille l'appli toutes les 30 minutes environ (il choisit le moment,
  appli fermée comprise) ; `news` (app.ts) demande à `/api/news` ce qui est arrivé depuis la
  dernière fois et l'appli pose au plus deux notifications : les morceaux, les catégories. Le
  premier réveil note seulement l'heure, et le serveur ne remonte jamais plus de 7 jours. Le
  réglage est dans la feuille du compte ; Android 13 et plus demandent l'autorisation, une fois,
  au moment de se connecter. Une notification push instantanée demanderait un projet Firebase.
  Un réveil ne se force pas : WorkManager, qui porte celui d'Exact, remet à plus tard une
  exécution demandée avant l'heure (`adb shell cmd jobscheduler run -f` compris).
- **Icônes.** Lanceur : `assets/icon-1024.png`, la houle pleine page (le lanceur la découpe).
  Lancement : la mer seule en Lin, `ondify-symbol-light-512.png`, à 112 dp, comme l'écran de
  chargement qui suit. Tous viennent du dépôt de marque, jamais redessinés.
- **Paroles et barre de lecture.** Les paroles ont leur propre défilement (`LyricLines`) : elles
  suivent la ligne chantée, le doigt les reprend, et elles reviennent seules trois secondes
  après. La barre de lecture ne réécrit jamais sa valeur pendant le glissement, et l'appli fige
  le temps tant que le pouce est posé (`SeekBar`, `holdTime`) : sinon le curseur reculait.
- **Mesurer.** Images affichées : `adb shell dumpsys SurfaceFlinger --frametimeline -all` (calque
  `com.obaxel.ondify`) après un `adb shell input swipe`. Temps de calcul : `adb shell simpleperf
  record --app com.obaxel.ondify --duration 3` (l'APK accepte le profilage), puis
  `simpleperf report --sort comm,dso`.

Le mode ambiance reste sur le web : l'appli ne l'a pas (trop lourd pour un téléphone, qui
n'entend pas non plus ce qu'il joue).

L'interface reprend celle du web avec les éléments natifs d'Exact : UI SDK est une bibliothèque
pour le navigateur (React), elle ne tourne pas dans l'appli. Les styles partagés (`Field`,
`Filled`, `Outlined`, `MenuRow`) sont dans `parts.contract`.

## Construire l'APK de production

Sans `apps/mobile/.env.local`, l'appli joint `https://ondify.obaxel.com`. Chaque version partagée
augmente `EXACT_BUILD_NUMBER` (sinon Android refuse la mise à jour) :

```bash
"$BUN" tools/android-media-controls.mjs apply
EXACT_VERSION=1.0.1 EXACT_BUILD_NUMBER=7 EXACT_UPDATE_TRUST=production \
  "$BUN" exact.mjs android --release --no-install --json
"$BUN" tools/android-media-controls.mjs revert
```

`revert` remet le code d'Exact tel quel, même après un build raté : le lancer à chaque fois
(`git -C .exact/checkout status --short` ne doit plus rien lister).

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
- `app.test.contract` : les tests (`"$BUN" exact.mjs test android`) ; `news.test.ts` les textes
  des notifications de nouveautés (`bun test`, lancé par `bun run check`).
- `strings/fr.json` : la table de textes de base, qui ne porte que la raison de l'autorisation
  des notifications (Android ne l'affiche pas, Exact l'exige).
- `gradle.lockfile`, `gradle-verification.xml` : les bibliothèques Maven verrouillées, exigées
  depuis que le réveil périodique apporte `androidx.work`. À réécrire avec
  `"$BUN" exact.mjs android --write-locks` quand un module en change (il construit et tente
  aussi une installation, refusée si le téléphone a un numéro de build plus haut).
