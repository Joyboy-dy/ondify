# Ondify · acteurs

## Rôles

| Rôle | Qui | Ce qu'il peut faire |
|---|---|---|
| **Super admin** | Le propriétaire. Son e-mail est défini dans une variable d'environnement | Tout. Il est le seul à gérer les admins, le quota de stockage et le stockage de secours (R2) |
| **Admin** | Une personne que le super admin ajoute depuis l'admin | Importer des morceaux, remplir les fiches (morceau, artiste, pochette, catégories), gérer les paroles, inviter des auditeurs (proposé) |
| **Auditeur** | Un proche invité | Se connecter, découvrir, écouter, télécharger pour l'écoute hors ligne |

> Il y aura une variable d'environnement où il y aura l'équipe admin qui sera définie, où le super admin, c'est-à-dire moi, j'aurai mon mail à l'intérieur. Et dans l'espace admin, je pourrais également ajouter d'autres personnes si je veux.

## Espaces

- **Public (écoute)** : découvrir, écouter, télécharger, écouter hors ligne. Réservé aux comptes connectés.
- **Admin** : importer et classer la musique, gérer les fiches, les paroles, les invitations, les admins et le stockage.
- Proposé : une seule application web, avec l'admin dans une section à part, visible seulement par les admins. La phase stack confirmera.
- Pas de page vitrine publique : l'appli n'est pas ouverte au grand public.

## Connexion

- **Aucune inscription libre.** On entre seulement par invitation, ou si son e-mail figure dans la variable d'environnement du super admin.
- **Invitation (proposé) :** l'admin génère un lien d'invitation et l'envoie lui-même (WhatsApp, e-mail…). La personne crée son compte en ouvrant le lien. Le lien ne sert qu'une fois et expire au bout de 7 jours. L'admin peut le révoquer avant usage.
  > Je ne veux pas faire des actions du genre, créer un compte pour la personne, lui envoyer les accès, ce genre de trucs. Je veux que ce soit easy, mais que ce soit robuste.
- **Super admin (proposé) :** son compte se crée à la première connexion avec l'e-mail défini dans la variable d'environnement.
- **Moyen de connexion :** e-mail et mot de passe (proposé). Le choix définitif se fait à la phase stack.

## Organisations

Aucune. Il n'y a qu'une bibliothèque, celle du propriétaire.

## Matrice rôle × droits

| Action | Super admin | Admin | Auditeur |
|---|---|---|---|
| Écouter, découvrir, télécharger hors ligne | ✅ | ✅ | ✅ |
| Importer un morceau | ✅ | ✅ | ❌ |
| Modifier les fiches (morceau, artiste, catégories) et les paroles | ✅ | ✅ | ❌ |
| Supprimer un morceau | ✅ | ✅ | ❌ |
| Inviter un auditeur, révoquer une invitation | ✅ | ✅ (proposé) | ❌ |
| Retirer l'accès d'un auditeur | ✅ | ✅ (proposé) | ❌ |
| Ajouter ou retirer un admin | ✅ | ❌ | ❌ |
| Changer le quota de stockage, régler le stockage de secours | ✅ | ❌ | ❌ |
