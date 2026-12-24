# dsh-yandex-ai-studio

[English](../README.md) | [Русский](README.ru.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md) | Français | [Deutsch](README.de.md) | [Português](README.pt.md)

Plugin DSH qui affiche votre compte Yandex et les limites de votre abonnement AI
Studio dans le coin inférieur gauche de la barre latérale.

![Le panneau du plugin dans le coin inférieur gauche de la barre latérale DSH](screenshot.png)

## Ce qu'il affiche

- Le nom du compte, l'adresse e-mail et l'organisation.
- La part restante des deux fenêtres de limites AI Studio (5 heures et hebdomadaire)
  sous forme de barres colorées : vert à partir de 50 %, jaune de 10 % à 50 %, rouge
  en dessous de 10 %. Lorsque le quota est épuisé (0 % restant), la barre est remplie
  entièrement en rouge.
- L'heure de réinitialisation de chaque fenêtre (survolez l'icône ⓘ), dans votre fuseau
  horaire local.
- L'interface suit la langue de DSH (Paramètres → Général → Langue). Les dictionnaires
  sont fournis pour zh, en, ja, es, fr, de, ru et pt.

## Installation

- Depuis un répertoire local : **Plugins → Add plugin** dans DSH et choisissez ce dossier.
- Depuis npm (une fois publié) : `dsh plugin add dsh-yandex-ai-studio` ou
  `pnpm add dsh-yandex-ai-studio`.

## Utilisation

1. Ouvrez le panneau du plugin dans le coin inférieur gauche de la barre latérale et
   cliquez sur le bouton de connexion (son libellé suit la langue de DSH).
2. La page de connexion Yandex s'ouvre dans une nouvelle fenêtre de votre navigateur
   par défaut. L'interface DSH n'est jamais remplacée.
3. Terminez la connexion ; le panneau affiche le compte et les limites automatiquement.
4. Si aucun id de dossier n'est connu, le panneau vous en demande un une fois. Il est
   stocké dans `yandex-ai-studio.json` dans le répertoire de profil DSH.
5. Utilisez l'icône à côté du nom du compte pour vous déconnecter.

## Données et trafic réseau

- La connexion utilise le client OAuth public de Yandex `yc.oauth.ai-agents` (PKCE,
  redirection de boucle `http://localhost:1455`).
- Le jeton de connexion OAuth est conservé dans le magasin d'identifiants local de DSH
  (lisible uniquement par votre utilisateur du système) pour que la connexion survive
  aux mises à jour du plugin et aux redémarrages de DSH ; la déconnexion le supprime.
  La route des modèles utilise le même jeton ; le plugin en garde une copie dans le
  magasin et la rafraîchit à la connexion. Tous les jetons ne sont envoyés qu'aux
  points de terminaison Yandex : userinfo de Cloud OAuth (nom et e-mail du compte),
  l'API de limites et le point de terminaison des modèles AI Studio, et Resource
  Manager / Organization Manager (noms du cloud et de l'organisation, pour affichage).
- Le point de terminaison des modèles AI Studio, l'API de limites et la recherche
  d'organisations acceptent le jeton OAuth directement comme Bearer ; aucun échange de
  jeton n'est requis. Lorsque le jeton de connexion lui-même expire, seule une nouvelle
  connexion peut le remplacer : le panneau affiche alors un bouton d'actualisation (son
  libellé suit la langue de DSH), et le plugin ne se réauthentifie jamais seul. Les ids
  de dossier et de cloud peuvent aussi être lus depuis le fichier de configuration de
  Yandex Cloud lorsqu'il est présent.
- Le seul réglage persistant est l'id du dossier.

## Routes de modèles DSH (automatique)

Le plugin enregistre sa propre route de fournisseur pi-ai (`yandex-ai-studio`) pour
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions) ; les modèles de
votre abonnement AI Studio apparaissent donc dans le sélecteur de modèles de DSH sans
configuration manuelle. La route utilise l'en-tête `OpenAI-Project: <folder-id>` (id de
dossier du panneau ou de `YC_FOLDER_ID`), et le plugin conserve l'identifiant
`YANDEX_AI_STUDIO_API_KEY` avec votre jeton OAuth de connexion actuel (le point de
terminaison l'accepte directement). Il est réenregistrée lorsque l'id de dossier change
ou lorsque vous vous connectez. Si vous aviez ajouté cette route à la main, vous pouvez
supprimer le doublon.

## Limitations

- La connexion persiste entre les redémarrages de DSH et les mises à jour du plugin (le
  jeton OAuth est conservé dans le magasin d'identifiants local) ; utilisez l'icône de
  déconnexion pour le supprimer.
- La fenêtre de connexion est ouverte par le processus hôte du plugin ; sous Windows, le
  navigateur par défaut est invité à ouvrir une nouvelle fenêtre afin qu'elle apparaisse
  au premier plan.
- Le nom de l'organisation est résolu de manière asynchrone après la connexion. Juste
  après un redémarrage, le panneau affiche la dernière valeur mise en cache dans le
  fichier de paramètres du profil (`yandex-ai-studio.json`) et la rafraîchit en
  arrière-plan ; lors du tout premier lancement, avant l'arrivée du premier
  rafraîchissement, l'adresse e-mail est affichée sous le nom du compte.
