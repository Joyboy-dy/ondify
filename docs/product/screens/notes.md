# Ondify · notes des écrans

Notes de la deuxième version des écrans (2026-12-09), après le retour du propriétaire :
trop générique (accueil noté 3/100), trop de pastilles et de badges, envie d'effets de verre
et d'un lecteur très bien pensé.

## Direction

- **Produit :** la bibliothèque musicale personnelle du propriétaire (ses morceaux, beaucoup
  générés par IA, et des artistes libres de droits), ouverte à quelques proches invités.
- **Caractère :** intime, posé, nocturne.
- **Monde :** une pièce d'écoute la nuit : des pochettes, une lampe, un casque. Les surfaces
  restent neutres (Nuit, Ardoise) ; la couleur vient des pochettes.
- **Moments :** la pochette en cours, dont la lumière passe à travers le verre du lecteur ; les
  paroles en grand, la ligne chantée en Lin.
- **Signature :** l'onde. La partie déjà écoutée de la barre de lecture est une onde tracée en
  Sable, le reste une ligne droite. Elle n'apparaît que là.

Règles retenues : pas de pastille ni de badge (les états s'écrivent en toutes lettres), Sable
une ou deux fois par écran, verre seulement sur ce qui flotte au-dessus du contenu (barre du
lecteur, panneau « À suivre », lecteur plein écran, onglets mobiles), titres sans point final.

## Références regardées

Pour s'inspirer de qualités, jamais pour copier une mise en page.

| Référence | Ce qu'on en retient |
|---|---|
| [Lyrics View — Music Player Widget UI](https://dribbble.com/shots/27486452-Lyrics-View-Music-Player-Widget-UI) (Dribbble) | Paroles monochromes, fondu en haut et en bas, ligne en cours en clair |
| [Recherche « liquid glass music »](https://dribbble.com/search/liquid-glass-music) (Dribbble) | Commandes sur une capsule de verre posée sur l'image ; la pochette floutée en fond |
| [Recherche « music player web app dark »](https://dribbble.com/search/music-player-web-app-dark) (Dribbble) | Contre-exemple : grilles de cartes, accent bleu partout, l'effet « tableau de bord » à éviter |
| [BPM Supreme](https://land-book.com/websites/71419-home-bpm-supreme-bpm) (Land-book) | Un mur de pochettes porte toute la couleur, l'interface reste noire |
| Apple Music, Plexamp, Roon (applis connues) | Paroles plein écran sur la pochette floutée ; couleur tirée de la pochette ; accueil éditorial |

## Icônes

**Phosphor** ([phosphor-icons/core](https://github.com/phosphor-icons/core), licence MIT) :
- poids *light* pour l'interface (trait fin, accordé à un logo « tracé plutôt que masse ») ;
- poids *fill* pour les commandes de lecture et l'onglet actif.

Le vocabulaire musical est complet : vinyle, file d'attente, aléatoire, répétition, scène.
Écartées :
- Lucide : trait unique, très répandu ;
- Hugeicons : trop chargé pour ce ton ;
- des icônes maison : trop de travail pour le MVP.

## Composants : UI SDK de Vercel

[UI SDK](https://ui-sdk.dev) ([vercel-labs/ui](https://github.com/vercel-labs/ui)) :
- licence Apache 2.0, en bêta ;
- une bibliothèque de comportements sans style (focus, clavier, sélection, fenêtres, glisser-déposer), avec un adaptateur React ;
- les agents s'en servent par le skill `ui-sdk`.

Le style reste celui d'Ondify. Composants prévus, à confirmer en phase stack :

| Besoin | Composant UI SDK |
|---|---|
| Barre de lecture, volume | Slider |
| Lecteur plein écran mobile | Drawer |
| Place utilisée, quota | Meter |
| Dépôt des fichiers | File Input |
| Paroles / À suivre | Toggle, Toolbar |
| Recherche | Command, Combobox |
| Révoquer un lien | Alert Dialog |
| Lien copié, import terminé | Toast |
| Mot de passe | Password Input |
| Rôle d'une invitation | Segmented Control |
| Raccourcis clavier | hook Shortcuts |

## Le lecteur, ce qu'il doit faire

- La lecture continue quand on change de page ; la barre flotte en bas, en verre.
- Fermer la barre : sur un écran tactile, la glisser vers le bas ; à la souris, la croix au-dessus de la barre, au survol.
- La barre de lecture montre le temps passé et le temps restant. Au survol, elle affiche le temps visé.
- Raccourcis : Espace lecture et pause, ← → avance ou recule de 5 s, ↑ ↓ monte ou baisse le son de 5 %, M coupe le son, L paroles, Q à suivre.
- Sélection dans une liste de morceaux : Ctrl+clic (⌘ sur Mac), ou « Sélectionner » dans le menu ⋯ sur un écran tactile. Ensuite un appui coche ou décoche, Maj+clic coche une plage, Ctrl+A tout, Échap annule. Une barre flottante au-dessus du lecteur ajoute la sélection à une playlist et, sur sa propre playlist, la déplace vers une autre ou la retire (après confirmation).
- Titres et noms sur une seule ligne : trop longs, ils finissent par « … ». Dans la barre de lecture et le lecteur plein écran, ils défilent en boucle, lentement, avec une pause au début de chaque tour ; dans les listes, seulement au survol de la ligne (ou au clavier). Rien ne bouge si le système demande moins d'animations.
- Immersion (à l'essai) : depuis le lecteur plein écran, la musique en scène plein écran, aux couleurs de la pochette et qui bouge avec le son ; seuls le titre et les commandes de lecture, qui s'effacent quand on ne touche à rien. Cinq scènes (vagues, métal liquide, coussins en apesanteur, ballons et formes, neige), belles aussi sans musique et choisies selon l'énergie du morceau ; T ou « Changer de scène » passe à la suivante.
- Paroles calées : la ligne en cours suit la musique. Toucher une ligne y saute. Si on fait
  défiler à la main, un bouton « Revenir à la ligne en cours » apparaît.
- « À suivre » : d'où vient la lecture (une catégorie, un artiste), l'ordre modifiable par
  glisser-déposer, aléatoire et répétition.
- Hors ligne : chaque morceau dit s'il est sur l'appareil.
- Commandes de l'écran verrouillé sur téléphone (Media Session), à prévoir en phase stack.

## Données des maquettes

- Les titres, artistes, prénoms, dates et chiffres sont des exemples inventés pour la maquette.
- Les pochettes sont dessinées en code.
- Les paroles d'exemple sont écrites pour la maquette.

## Refaire une planche

Les sources avec leurs repères (`@@HEAD@@`, `@@COVERS@@`, `@@IC:…@@`, `@@ADMINASIDE@@`) sont dans `build/src/`. `python build/build.py <Planche>.dc.html` écrit la planche complète dans `project/`, à publier ensuite sur le canevas.
