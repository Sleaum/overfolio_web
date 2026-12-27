# Consignes pour Claude

Ce fichier est lu au début de chaque session sur ce dépôt. Le README décrit le projet (installation, architecture, fonctionnement). Il est très long : ne pas le lire en entier, y chercher (`grep`) la section, la page ou le fichier concerné avant de modifier le code.

## Façon de travailler

- **Une PR par modification**, toujours créée à partir du `main` à jour (`git fetch origin main`). Ne jamais ajouter de commit à une PR déjà ouverte : elle peut être mergée à tout moment, et le commit serait perdu.
- Commits et PR en français, avec un titre qui dit ce qui change pour l'utilisateur.
- **README à tenir à jour dans la même PR** que le code : arborescence, pages, graphiques, schémas, apparence.
- Vérifier avant de pousser : `cd frontend && npm run build` (vérification TypeScript, build Vite avec le contrôle des couleurs et des clés de langue, puis tests Vitest). Si le backend change, lancer aussi ses tests : `python manage.py test` dans `backend` (avec Docker : section « Tests » du README).
- Interface et documentation en français ; tutoiement dans les textes de l'interface.

## Couleurs et mode clair / sombre

- **Les couleurs sont dans `frontend/src/lib/theme.js`** (interface et séries, clair et sombre) ; `frontend/src/lib/palette.js` y ajoute celles des graphiques (teintes des types d'actifs…). Ne jamais écrire une valeur de couleur ailleurs.
- Composants : uniquement les classes de couleur (`bg-paper`, `text-ink`, `border-line`…), jamais `bg-white`, `text-black` ni de code couleur. Le build ne contrôle que les fichiers de `src/lib` : dans un composant, c'est à vérifier soi-même.
- Graphiques : couleurs prises dans `frontend/src/lib/palette.js`. Une couleur volontairement fixe (texte blanc sur une couleur de série) porte le commentaire `// couleur fixe` sur sa ligne, sinon le build affiche un avertissement.

## Langues

- Site en français (défaut et secours), anglais et thaï. **Aucun texte en dur** dans un composant ou un graphique : une clé dans `frontend/src/i18n/fr.json`, `en.json` **et** `th.json` (le build s'arrête s'il en manque une), puis `t('rubrique.cle')`. Le build vérifie aussi que chaque clé écrite dans le code existe.
- Nombres et dates : toujours par `frontend/src/lib/format.js` (langue active), jamais `new Intl.…('fr-FR')`.
- Ne pas traduire les données de la feuille (instruments, types d'actifs, colonnes) ni les adresses des pages.
- **Noms des menus toujours en anglais**, dans toutes les langues (Sheet, Charts, Snapshot, Monte Carlo, Overview…). La liste est dans `frontend/src/i18n/menu.js` (`MENU_NAMES`) : y ajouter tout nouveau menu, jamais dans les fichiers de langue. Tout le reste est traduit, y compris les titres des pages ; une phrase qui renvoie à un menu reprend son nom anglais.
- Tout le site est traduit : tout nouveau texte arrive dans les trois langues dans la même PR, avec les mots du **glossaire** du README (section « Langues »).
- Graphiques : titre, résumé, explication et source en getters (`get title() { return t(…) }`), jamais en chaîne fixe.
- Erreurs de l'API : toujours avec un `code` (`backend/core/errors.py`), traduit dans la rubrique `apiErrors` des fichiers de langue.

## Montants

- Tout montant s'écrit avec `formatAmount` (ou `money`, `axisAmountFormatter`) de `frontend/src/lib/format.js` : c'est ce qui le masque quand le bouton Privacy est activé (`lib/privacy.js`).

## Préférences

- Toute préférence gardée par le navigateur passe par `frontend/src/lib/preferences.js` (liste `PREFERENCES`) : jamais d'appel direct à `localStorage`. C'est ce qui permettra de les ranger sur le compte plus tard.
- Les réglages à retrouver sur tous les appareils vont dans le **profil en base** (`backend/profiles`, `GET /api/profile/`) : langue, devise, mode clair / sombre, Privacy, couleurs des types d'actifs, patrimoine d'usage, cible, FIRE… (liste à jour : `backend/profiles/models.py`). Un profil par compte connecté (`current_profile`).

## Comptes, connexion et droits d'accès

La connexion se fait avec un compte Google (`backend/accounts`, page `/newpage`, `frontend/src/lib/auth.js`) : session Django, compte retrouvé par l'identifiant Google `sub`. **Garder l'adresse `/newpage`.**

Trois niveaux d'accès (`backend/core/access.py` pour l'API, `frontend/src/lib/access.js` pour les pages) :

- sans session : accueil, connexion, pages légales, Tutorial, Demo, et Charts en démo (données fictives) ; l'API répond 401 `login_required` ;
- membre (connecté, sans abonnement) : GoogleSheet, Resources, abonnement, et Charts en démo ; le reste de l'API répond 402 `subscription_required` ;
- accès complet (abonnement, accès gratuit ou propriétaire) : tout le site, sauf Admin et Visibility, réservés au propriétaire.

Pour toute nouvelle fonction :

- toute nouvelle route sous `/api/` demande par défaut un accès complet (`FullAccess`). Pour l'ouvrir aux membres : `@permission_classes([SignedIn])` et une ligne dans `backend/core/member_routes.json`. `Anyone` (sans session, avec `OPEN_THROTTLES`, et une ligne dans `visitor` du même fichier) : données fictives ou publiques seulement, jamais celles d'un compte. Ses tests se connectent avec `SignedInTestCase` (`backend/core/testing.py`) ;
- avec une session, les requêtes qui modifient exigent le jeton CSRF : passer par `request()` de `frontend/src/lib/api.js` (qui l'ajoute), jamais un `fetch` direct ; côté Django, ne pas désactiver l'authentification d'une vue (`authentication_classes([])`) ;
- un réglage propre à une personne et à retrouver sur tous ses appareils va dans le profil (`current_profile`) ; un réglage propre à un navigateur reste dans `lib/preferences.js` ;
- configuration GoogleSheet et données synchronisées sont **par compte** : toute lecture ou écriture de `SheetConfig` / `SheetTable` passe par `config.request_owner(request)` et filtre sur `user` ; rien ne vient du `.env` ;
- ne jamais écrire un jeton, un code OAuth, un secret ou une donnée sensible dans la console ou les logs.

## Sécurité

- Ne jamais commiter de secret : `.env`, clés privées, identifiants Google.
- **Aucune donnée personnelle dans le dépôt**, qui est public : ni montant, ni quantité, ni libellé repris de la feuille d'un utilisateur, que ce soit dans le code, les tests, le README, un commit, une PR ou une capture d'écran. Tests et exemples : données inventées, libellés compris. Pour vérifier un calcul sur une vraie feuille, travailler hors du dépôt et ne publier que la conclusion, sans chiffre.
- Une clé SSH privée (`keysave`) a été commitée par erreur puis retirée : elle reste dans l'historique git, ne jamais la réutiliser. Le `.gitignore` de la racine exclut désormais `.env`, les clés et les fichiers de compte de service.
