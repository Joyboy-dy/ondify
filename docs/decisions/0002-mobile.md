# 0002 · Application mobile Android avec Exact

Date : 2026-12-11 · Statut : proposée

## Contexte

La version web est en ligne (https://ondify.obaxel.com). Le propriétaire veut maintenant une
application mobile, avec le nouveau framework d'Expo, **Exact** (https://exact.expo.dev). Son
téléphone est un **Android**. L'iPhone et la télé viendront plus tard, ou pas.

Ce qu'Exact apporte, lu dans sa documentation le 2026-12-11 :
- des écrans écrits en **Contract** (son propre langage), une partie données en TypeScript (`app.ts`)
  qui peut importer des paquets JavaScript ; Android dessine en Material 3, avec de vrais champs natifs ;
- un lecteur `audio` relié à la **session média** du système : écran verrouillé, notification,
  boutons du casque, morceau suivant et précédent ;
- des **téléchargements finis par le système** (`@exact/background-transfer`), même app fermée, avec
  en-têtes, et des fichiers lus ensuite depuis `app:/data` sans réseau ;
- une session native gardée dans un **secret** (`secret.keep`) et envoyée en jeton `Bearer` ;
- la construction Android **depuis Windows** (NDK `windows-x86_64`), un APK signé installable
  directement sur le téléphone, sans Play Store ;
- licence MIT.

Limites connues : Exact est sorti le 2026-11-02, n'a pas de version 1.0 et change tous les jours
(pas de paquet versionné : une copie locale du dépôt `expo/exact`, figée à un commit). Rien de
l'interface web (React, UI SDK) n'est réutilisable : seuls l'API et les schémas le sont.

## Décision

1. **Même dépôt, dossier `apps/mobile`.** Un seul contrat avec l'API : `packages/shared` (schémas Zod,
   types) sert aux deux, et un changement d'API et de l'appli tient dans un commit. Pas de conteneur :
   l'appli n'est pas déployée sur le serveur, elle devient un APK.
2. **Hors de l'espace de travail Bun de la racine.** Les modules d'Exact pointent vers sa copie locale
   (`.exact/checkout`, ignorée par git), absente des images Docker : `apps/*` devient une liste
   explicite (`apps/web`, `apps/api`, `apps/worker`) et `apps/mobile` a son propre `package.json`,
   son propre `bun.lock` et sa commande de vérification. `bun run check` et la CI ne changent pas.
3. **Copie d'Exact hors du dépôt**, dans `dev-workspace/_dev-ressources/exact`, à côté des autres
   outils ; le commit utilisé est noté dans `apps/mobile`.
4. **Espace auditeur seulement.** L'administration (import, fiches, paquets) reste sur le web.
5. **Marque :** thème sombre seul, Nuit, Lin, Sable, Ardoise et Cendre dans `app.forma`, police Manrope.
   Contrôles et icônes du système (Material) pour rester natif ; textes en français, avec « tu ».
6. **Distribution :** APK signé, installé à la main sur le téléphone. La clé de signature reste hors
   du dépôt (variables `EXACT_KEYSTORE…` de l'environnement local).

## Changements côté API

- **Jeton de session** : plugin `bearer` de Better Auth. Le web garde son cookie.
- **Liens signés pour le son et les images** : un lecteur `audio` ou une `image` ne peut pas envoyer
  d'en-tête `Authorization`. L'API donne des adresses `…/audio?ticket=…` et `…/images/:id?ticket=…`,
  signées (HMAC avec le secret de Better Auth), liées au compte et au fichier, valables 12 h. Un test
  unitaire couvre la signature, l'expiration et un ticket pris pour un autre fichier.
- Les téléchargements hors ligne passent par le jeton `Bearer`, comme les autres appels.

## Conséquences

- Deux interfaces à tenir : une fonction d'écoute ajoutée sur le web n'arrive pas seule sur mobile.
- Mises à jour d'Exact à faire à la main, avec le risque qu'une nouvelle version casse l'appli :
  on reste sur le commit noté tant que rien ne pousse à changer.
- Pas de construction de l'APK en CI pour l'instant (Rust nightly, SDK Android) : elle se fait sur le
  PC du propriétaire. À revoir si l'appli est partagée avec les proches.
- La télé Samsung tourne sous Tizen, qu'Exact ne vise pas : hors de cette décision.
