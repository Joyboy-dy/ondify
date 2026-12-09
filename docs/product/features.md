# Ondify · fonctionnalités

## MVP

| Fonctionnalité | Espace | Source de l'idée |
|---|---|---|
| Compte super admin créé à la première connexion avec l'e-mail de la variable d'environnement | admin | propriétaire |
| Liens d'invitation (usage unique, 7 jours, révocables), avec le rôle auditeur ou admin | admin | propriétaire ; open source : Koel |
| Ajouter ou retirer un admin, retirer l'accès d'un auditeur | admin | propriétaire |
| Import par le navigateur, plusieurs fichiers à la fois, avec détection des doublons | admin | propriétaire ; open source : Koel |
| WAV et FLAC convertis en AAC 256 kbit/s à l'import ; MP3 et M4A gardés tels quels | admin | propriétaire ; proposé |
| Quota d'espace (10 Go au départ, réglable), import refusé avec un message clair | admin | propriétaire |
| Fiche morceau : titre, artiste, pochette, catégories, licence ; case « généré par IA » qui range le morceau dans la catégorie IA | admin | propriétaire |
| Fiche artiste : nom, photo, bio, liens, morceaux | admin | propriétaire |
| Pochettes et photos d'artistes : image déjà intégrée au fichier reprise à l'import, sinon recherche de pochette dans MusicBrainz et Cover Art Archive, photo d'artiste depuis Wikimedia Commons, ou image importée à la main ; l'admin choisit, une copie est gardée dans le stockage avec sa source et son crédit | admin | propriétaire ; proposé |
| Actions de l'admin ouvertes aux agents IA par WebMCP (créer une catégorie, poser une pochette ou une photo, remplir une fiche, importer) : mêmes droits que l'admin connecté, suppressions confirmées par une personne ; l'appli marche aussi sans, WebMCP n'étant encore activé par défaut dans aucun navigateur | admin | propriétaire |
| Paroles : coller les paroles, calage automatique sur la musique, correction à la main, stockage en LRC | admin | propriétaire ; open source : faster-whisper |
| Stockage S3 : RustFS par défaut, Cloudflare R2 réglable en secours | admin | propriétaire |
| Lecteur web : lecture continue en changeant de page, file d'attente, suivant et précédent | public | concurrent : tous |
| Paroles qui défilent en direct pendant l'écoute | public | propriétaire |
| Découvrir : accueil avec nouveautés, catégories (dont IA), artistes, recherche par titre ou artiste | public | propriétaire |
| Écoute hors ligne : appli web installable, téléchargement d'un morceau ou d'un album dans l'appli | public | propriétaire |

## Plus tard

- **Appli mobile :** après la version web, avec le framework Expo que le propriétaire veut explorer.
- **Appli télé :** sur la Samsung du propriétaire, une fois sa fiche reçue. Elle passera sans doute par la version web, car la télé tourne sous Tizen.
- **Transcription automatique des paroles inconnues (proposé) :** pour les morceaux sans paroles fournies. Elle demande beaucoup de calcul au serveur ; le calage de paroles déjà connues suffit pour commencer.
- **Playlists et favoris par personne (proposé) :** tous les concurrents les ont.
- **Bascule guidée vers R2 :** recopie des fichiers et changement de stockage depuis l'admin (proposé). Au MVP, le réglage existe et la recopie se fait avec rclone.

## Jamais

- **La publicité.** C'est la première raison d'être d'Ondify.
- **L'inscription libre.** On n'entre que sur invitation.

## Écarté

- **L'API Spotify pour les images :** le mode développeur demande un compte Premium et limite l'appli à cinq utilisateurs ; les conditions interdisent de garder les images au-delà du strict nécessaire et de les flouter, alors que les écrans floutent la pochette en cours.

## Volume attendu

- **Utilisateurs :** le propriétaire et quelques proches, moins de 10 personnes.
- **Données :** 10 Go au départ, soit environ 1 500 morceaux en AAC 256 kbit/s. Jusqu'à environ 200 Go disponibles sur le serveur.
