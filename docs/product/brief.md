# Ondify · brief

## L'idée (mots du propriétaire)

> Je compte créer ma propre application de musique, en fait, de gestion de musique pour écouter de la musique et ce sera mes propres musiques que je veux qui seront dessus. Par exemple, mes musiques générées par IA, comme ça je pourrais les écouter. Je voudrais faire une version web, une version mobile et une version pour ma télé si besoin. […] l'idée c'est de pouvoir écouter de la musique, de pouvoir importer de la musique et de pouvoir l'écouter via mon application sans problème, et même de télécharger pour écouter hors ligne.

> Ce sera une application bien structurée. Il y aura la partie admin où je vais importer les médias […] comme une vraie application de musique, comme Spotify par exemple. […] il y aura un espace admin pour gérer tout ce côté et l'espace public pour juste découvrir, se connecter, découvrir, écouter, télécharger, écouter hors ligne.

## Problème

Les morceaux du propriétaire (générés par IA, ou d'artistes libres de droit) restent dans le générateur ou dans des fichiers. Aucune appli ne les présente comme une vraie bibliothèque, sur tous ses écrans, hors ligne compris.

Ce qu'il vit aujourd'hui avec les lecteurs de son téléphone :
- > Les applications mobiles actuelles sur mon téléphone qui m'aident à lire de la musique commencent à me faire chier avec des publicités affichées partout. Même les applications natives du téléphone.
- > Il n'arrive pas à identifier les vraies musiques que je veux écouter […] en écoutant une musique, je peux facilement tomber sur un fichier audio que j'ai reçu sur WhatsApp.
- > L'organisation n'est pas claire, c'est pas net, c'est vraiment bizarre.

## Public

Le propriétaire d'abord, puis quelques proches qu'il invite. Jamais ouvert au grand public.

> C'est à usage personnel et je pourrais également partager à des proches […] leur envoyer un lien d'invitation spécifique pour qu'ils puissent créer un compte et se connecter, mais ce sera pas ouvert au grand public. Non, non, non, loin de là.

> Je veux que ce soit easy, mais que ce soit robuste pour ne pas permettre n'importe quelle inscription publique.

## Promesse

Proposé : Ondify est un lecteur de musique personnel, auto-hébergé et sans publicité. On y importe ses propres morceaux, y compris ceux créés par IA, on les classe proprement et on les écoute partout, paroles en direct, même hors ligne. Les proches y entrent sur invitation.

## Ce qui le distinguera

Proposé, d'après la recherche (`research.md`) :
- **Une catégorie IA, et les paroles du générateur calées automatiquement sur la musique.** Aucun concurrent ne le fait.
- **Le hors ligne et les paroles en direct dans la même appli,** sur le web puis sur mobile et télé. Ailleurs, il faut une appli tierce comme Symfonium.
- **L'invitation des proches incluse.** Koel la fait payer (Koel Plus), Navidrome et Jellyfin ne la proposent pas.
- **L'import et les fiches dans l'interface,** comme Koel, alors que Navidrome et Jellyfin lisent un dossier.
- **Rien d'autre que la musique choisie :** pas de publicité, et pas de messages vocaux ou d'audios WhatsApp mélangés aux morceaux.

## Ce qui doit marcher en premier

- Une version web, auto-hébergée.
- Espace admin : importer les morceaux. Un morceau IA va dans une catégorie IA à part. Un morceau « naturel » reçoit une fiche (artiste, cover, informations utiles), avec peut-être une fiche par artiste.
- Espace public : se connecter, découvrir, écouter, télécharger, écouter hors ligne.

## Hors du MVP et jamais

- Plus tard : la version mobile, puis la version télé.
- Jamais : la publicité (proposé, d'après le problème décrit).
- Jamais : l'inscription libre. On n'entre que sur invitation.

## Modèle économique

Aucun pour l'instant : usage personnel.

## Notes pour la phase stack (dites par le propriétaire le 2026-12-08)

- **Nom :** Ondify, vérifié le 2026-12-08. Aucune appli de ce nom sur l'App Store ni sur Google Play, aucune marque à ce nom dans TMview. `ondify.app` et `ondify.io` libres. `ondify.com` déjà réservé par quelqu'un.
- **Hébergement :** son serveur Hostinger (KVM 4 ou KVM 8), qui a environ 200 Go libres. Les fichiers sont stockés sur le disque de ce serveur.
- **Stockage (décision proposée par Groundwork, à confirmer à la phase stack) :**
  - L'appli ne parle qu'en API S3.
  - En temps normal, les fichiers vont dans un **RustFS** qui tourne dans un conteneur du projet, sur le disque du serveur.
  - **Cloudflare R2 reste une solution de secours :** pour basculer, on change l'adresse et les clés. Les données se recopient avec rclone. > Ce sera implémenté, il y aura de la place pour ça, mais ce sera pas l'absolu. Ce sera une issue de secours.
  - Pourquoi RustFS : le propriétaire l'utilise déjà dans plusieurs projets. Il est sous licence Apache 2.0, a une console web et gère les quotas par bucket. Il est passé en version stable 1.0 en septembre 2026 (1.0.7 le 26 novembre 2026).
  - L'alternative écartée est Garage (AGPL, v2.6.0) : plus ancien et plus léger, mais sans console web ni versionnement. Comme tout passe par l'API S3, on peut changer d'avis plus tard sans toucher au code.
- **Quota :** l'appli limite l'espace utilisable, 10 Go au départ, et le propriétaire l'augmente depuis l'admin. L'appli refuse un import qui dépasse la limite, avec un message clair. Un quota sur le bucket sert de filet de sécurité.
- **Formats (proposé) :** les morceaux du propriétaire arrivent en **WAV**. Il avait dit « MKV » par erreur et l'a corrigé le 2026-12-08. Il veut des fichiers légers, sans perte de qualité audible.
  - WAV ou FLAC importé : converti en AAC 256 kbit/s, la qualité d'Apple Music, où la différence ne s'entend pas. Environ 7 Mo par morceau, soit environ 1 500 morceaux dans 10 Go. Les WAV originaux restent chez le propriétaire (PC ou disque externe).
  - Variante sans aucune perte : FLAC, environ 20 Mo par morceau, soit environ 500 morceaux dans 10 Go. Le choix entre les deux se fait à l'arrêt 1.
  - Fichier déjà compressé (MP3, M4A) : gardé tel quel, sans réencodage.
- **Paroles (proposé) :** les paroles sont stockées dans l'appli, au format LRC (le texte avec ses horodatages), quel que soit le format du fichier audio. Elles peuvent venir de trois sources :
  - les paroles données par le générateur IA, collées dans l'admin puis calées automatiquement sur la musique ;
  - une transcription automatique ;
  - une correction à la main dans l'admin.

  Elles s'affichent en direct pendant l'écoute.
- **Mobile :** il veut explorer le nouveau framework d'Expo, https://exact.expo.dev/ (à vérifier à la phase stack).
- **Télé :** une Samsung (« S24 », modèle exact à préciser). Il enverra la fiche de la télé le moment venu.
