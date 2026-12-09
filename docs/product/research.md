# Ondify · recherche (2026-12-08)

Pages lues le 2026-12-08. Plusieurs pages de Plex et de Subsonic ont répondu 403 ; ce qui en est dit vient d'extraits de recherche.

## Concurrents

| Nom | Ce qu'il fait | Public | Fonctionnalités phares | Prix | Ce qui le démarque | Source |
|---|---|---|---|---|---|---|
| Navidrome | Serveur de streaming de sa collection, auto-hébergé, lecteur web + applis tierces | Particuliers avec une collection de fichiers | Très léger (Raspberry Pi), multi-bibliothèques, transcodage à la volée, API OpenSubsonic, multi-utilisateur, paroles lues depuis les tags et des fichiers externes, liens de partage publics | Gratuit (GPL-3.0) | Le plus léger, le plus recommandé pour la musique perso. Pas d'import par l'interface : il lit un dossier | [navidrome.org/docs/overview](https://www.navidrome.org/docs/overview/), [comparatif dev.to](https://dev.to/selfhostingsh/navidrome-vs-jellyfin-for-music-which-should-you-self-host-23f0) |
| Jellyfin | Serveur multimédia complet (musique, films, séries…) | Foyers, un serveur pour tout | Clients web, Android, iOS, Android TV, tvOS, Fire TV, Roku, Kodi | Gratuit, dons (GPL-2.0) | Le seul avec de vrais clients télé officiels. Jugé moyen pour la musique | [jellyfin.org](https://jellyfin.org/), [comparatif jellywatch](https://jellywatch.app/blog/jellyfin-vs-navidrome-best-self-hosted-music-server-2026) |
| Funkwhale | Plateforme audio fédérée (ActivityPub) avec téléversement | Partage avec des proches ou le réseau | Téléversement de sa bibliothèque, partage avec amis/famille/pod, fédération, clients Subsonic | Gratuit, dons (licence non trouvée) | Le seul pensé pour le téléversement et le partage. Installation plus longue | [funkwhale.audio](https://www.funkwhale.audio/), [docs](https://docs.funkwhale.audio/) |
| Koel | Streaming de sa musique, interface web soignée, applis Koel Player | Particuliers, petits groupes | Téléversement, édition des métadonnées et pochettes, multi-utilisateur, listes intelligentes, enrichissement MusicBrainz/Last.fm. **Koel Plus (payant)** : stockage S3, bibliothèque par utilisateur, partage, SSO | Community gratuit (MIT) ; Plus en achat unique (prix non trouvé) ; cloud (prix non trouvé) | Le plus proche du besoin : import et fiches dans l'interface. Partage réservé à l'offre payante | [koel.dev](https://koel.dev/), [comparatif](https://selfhosting.sh/compare/koel-vs-navidrome/) |
| Plex + Plexamp | Serveur multimédia avec l'appli musicale Plexamp | Foyers | Hors ligne avec le Plex Pass | Plex Pass 6,99 $/mois, 69,99 $/an ; 249,99 $ pour 5 ans ; 749,99 $ à vie depuis le 1er juillet 2026 | Très répandu. Fermé, payant pour le hors ligne, dépend d'un compte Plex | [annonce plex.tv](https://www.plex.tv/blog/new-lifetime-plex-pass-pricing/), [MacRumors](https://www.macrumors.com/2025/03/19/plex-price-increase/) |
| Ampache | Serveur web audio/vidéo depuis 2001 | Collectionneurs | Podcasts, radio, listes intelligentes, API native + OpenSubsonic + DLNA, filtres par utilisateur | Gratuit (AGPL-3.0) | Le plus de protocoles, dont DLNA pour les télés | [ampache.org](https://ampache.org/) |
| Subsonic | Serveur historique à l'API REST ouverte | Particuliers | Chromecast, Sonos, DLNA, conversion à la volée, paroles et pochettes | Non trouvé | Référence de l'API reprise par Navidrome, Koel et d'autres | [subsonic.org](https://www.subsonic.org/pages/index.jsp) |

**Alternatives indirectes :**

| Nom | Ce que c'est | À retenir | Source |
|---|---|---|---|
| YouTube Music, téléversement | Service en ligne où l'on envoie ses propres fichiers | Jusqu'à 100 000 morceaux (FLAC, M4A, MP3, OGG, WMA), écoute sans pub et hors ligne même sans Premium. Envoi depuis un ordinateur, pas auto-hébergé, pas d'invitation de proches | [support Google](https://support.google.com/youtubemusic/answer/9716522), [Android Authority](https://www.androidauthority.com/youtube-music-personal-uploads-3607287/) |
| Apple Music, iTunes Match | Bibliothèque personnelle dans le nuage Apple | Abonnement annuel, envoi depuis Mac ou PC, pas d'envoi depuis Android | [support Apple](https://support.apple.com/en-us/108935) |
| Suno, bibliothèque du générateur | Générateur de musique IA | Gratuit sans téléchargement ; Pro 10 $/mois (20 téléchargements), Premier 30 $/mois (60), Platinum 120 $/mois (120). C'est un générateur, pas un lecteur de bibliothèque | [suno.com/pricing](https://suno.com/pricing) |
| Symfonium | Lecteur Android pour Navidrome, Jellyfin, Plex… | Cache hors ligne, paroles synchronisées, Android Auto, Android TV. Achat unique, Android seulement | [symfonium.app](https://symfonium.app/) |

## Ce que le marché attend · ce que personne ne fait bien

**Le minimum attendu :**
- lire ses propres fichiers sans publicité ;
- plusieurs utilisateurs ;
- conversion à la volée ;
- applis mobiles, souvent tierces via l'API Subsonic.

**Ce que personne ne fait bien :**
- **Une catégorie dédiée à la musique générée par IA :** aucun ne la propose.
- **Une seule expérience web, mobile et télé**, avec hors ligne et paroles synchronisées livrés ensemble. Les paroles synchronisées dépendent presque partout d'un client tiers comme Symfonium, et la page de Navidrome ne les mentionne pas.
- **Le partage sur invitation :** il est soit absent, soit payant (Koel Plus), soit lié à la fédération (Funkwhale).
- **L'import avec fiches dans l'interface :** seul Koel le fait bien. Navidrome et Jellyfin lisent un dossier.

## Open source

Aucun projet ne couvre les six fonctions voulues : import par le navigateur avec conversion audio, fiches, streaming et hors ligne, paroles synchronisées avec transcription, invitations, et quota S3.

Les chemins de fichiers viennent des listings des dépôts : leur existence est vérifiée, leur contenu n'a pas été lu. Pour chaque dépôt, l'activité donne le dernier push, puis la dernière version et le nombre d'étoiles quand ils sont connus.

| Projet | Dépôt | Activité | Stack | Licence | Usage permis | Fonctionnalités utiles (liens) |
|---|---|---|---|---|---|---|
| Koel | [koel/koel](https://github.com/koel/koel) | 2026-12-06 · v10.0.0 (2026-11-29) · 17,4 k ★ | PHP Laravel + Vue | MIT (`LICENSE.md`) | Reprise permise avec la mention. **À vérifier** : le stockage cloud est peut-être réservé à Koel Plus (payant), et un dossier pourrait avoir une autre licence | Import [UploadService.php](https://github.com/koel/koel/blob/master/app/Services/Upload/UploadService.php), doublons [DuplicateUploadService.php](https://github.com/koel/koel/blob/master/app/Services/Upload/DuplicateUploadService.php) · ffmpeg [Transcoding](https://github.com/koel/koel/tree/master/app/Services/Transcoding) · fiches [ArtistService.php](https://github.com/koel/koel/blob/master/app/Services/ArtistService.php), [SongService.php](https://github.com/koel/koel/blob/master/app/Services/SongService.php) · streaming [Streamer/Adapters](https://github.com/koel/koel/tree/master/app/Services/Streamer/Adapters) · PWA [PwaManifestService.php](https://github.com/koel/koel/blob/master/app/Services/PwaManifestService.php) · LRC [SimpleLrcReader.php](https://github.com/koel/koel/blob/master/app/Services/SimpleLrcReader.php) · invitations [UserInvitationService.php](https://github.com/koel/koel/blob/master/app/Services/UserInvitationService.php) · S3 [S3CompatibleStorage.php](https://github.com/koel/koel/blob/master/app/Services/SongStorages/S3CompatibleStorage.php) |
| Navidrome | [navidrome/navidrome](https://github.com/navidrome/navidrome) | 2026-12-08 · v0.65.0 (2026-11-29) · 25,2 k ★ | Go + React | GPL-3.0 | Inspiration seulement | Paroles LRC, TTML, SRT [lyrics_lrc.go](https://github.com/navidrome/navidrome/blob/master/model/lyrics_lrc.go), [core/lyrics](https://github.com/navidrome/navidrome/tree/master/core/lyrics) · ffmpeg [core/ffmpeg](https://github.com/navidrome/navidrome/tree/master/core/ffmpeg) · flux [core/stream](https://github.com/navidrome/navidrome/tree/master/core/stream) · pochettes [core/artwork](https://github.com/navidrome/navidrome/tree/master/core/artwork) |
| WhisperX | [m-bain/whisperX](https://github.com/m-bain/whisperX) | 2026-11-21 · 26,6 k ★ | Python | BSD-2-Clause | Reprise permise avec la mention | Cale des paroles connues sur l'audio, au mot près : [alignment.py](https://github.com/m-bain/whisperX/blob/main/whisperx/alignment.py) · transcription [transcribe.py](https://github.com/m-bain/whisperX/blob/main/whisperx/transcribe.py) |
| LRCGET | [tranxuanthang/lrcget](https://github.com/tranxuanthang/lrcget) | 2026-11-20 · 3,4 k ★ | Rust (Tauri) + Vue | MIT | Reprise permise avec la mention | Paroles synchronisées et base LRCLIB [lrclib](https://github.com/tranxuanthang/lrcget/tree/main/src-tauri/src/lrclib), [parser](https://github.com/tranxuanthang/lrcget/tree/main/src-tauri/src/parser) |
| whisper-subs | [GeiserX/whisper-subs](https://github.com/GeiserX/whisper-subs) | 2026-12-08 · 137 ★ | C# (.NET), greffon Jellyfin | GPL-3.0 | Inspiration seulement | Génère des `.lrc` avec whisper.cpp, séparation de la voix en option (fonction expérimentale) |
| Vault | [bungleware/vault](https://github.com/bungleware/vault) | 2026-04-08 · 20 ★ | Go + TypeScript | AGPL-3.0 | Inspiration seulement | Comptes par lien d'invitation, partage par lien avec mot de passe. Petit projet |

**Ce que la recherche apprend pour Ondify :**
- **Invitations, import et S3 :** Koel est la meilleure référence, et sa licence MIT permet de reprendre son code. Il est écrit en PHP : on s'en inspire pour la logique.
- **Paroles :** WhisperX sait caler des paroles déjà connues sur la musique. C'est exactement le cas des morceaux IA, dont le générateur fournit les paroles.
- **Ce qu'aucun projet ne fait :** gérer un quota d'espace, proposer un vrai mode hors ligne avec cache audio. Ondify devra les écrire.

## Ce qui n'a pas été trouvé

- Prix de Koel Plus et du cloud Koel.
- Licence de Funkwhale.
- Date de dernière version des dépôts : non affichée sur les pages lues.
- Pages officielles de Plex et de Plexamp (erreur 403) : paroles et hors ligne non vérifiés.
- Prix de Subsonic Premium et de Symfonium.
- Paroles synchronisées natives et invitation sur Jellyfin, Funkwhale et Ampache.
- Udio et les autres générateurs, ainsi que les lecteurs locaux sans publicité (Poweramp, Musicolet) : non étudiés.
- Funkwhale côté code : le dépôt GitLab était inaccessible (404 puis 502).
- Un quota d'espace dans un projet musical, un cache audio hors ligne dans Koel : rien trouvé.
