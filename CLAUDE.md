# Le Bar — guide complet pour Claude

Lis ce fichier en entier avant de toucher au projet. Il explique ce qu'est l'appli, comment elle marche,
où sont les données et les règles à ne jamais enfreindre.

## 1. Contexte

- Propriétaire : **Quentin**. Il parle **français** et utilise surtout son **téléphone**. Réponds en français,
  de façon courte, et explique simplement : il n'est pas développeur.
- L'appli sert à ses soirées cocktails à la maison :
  - **la carte** pour les invités : publique, accessible par QR code ;
  - **l'espace barman** pour Quentin, protégé par un code PIN. Il contient les commandes, les recettes, le stock,
    les courses, les stats et l'éditeur ;
  - le **mode soirée** : quand Quentin l'ouvre, les invités commandent depuis la carte et il reçoit les commandes
    dans l'onglet Commandes (sonnerie + vibration).
- En ligne : **https://le-bar.vercel.app** (alias : le-bar-we-caps.vercel.app).

## 2. Règles d'or

1. **Ne jamais remettre les stocks à zéro ni les écraser.** Quentin saisit ses vrais stocks dans l'appli.
   Ils vivent dans Vercel Blob (`bar/state.json`), pas dans le code. Un déploiement de code ne les touche pas.
   Toute modification de données passe par une migration qui ne modifie que les champs visés
   (voir section 7) et **jamais `stock`**, sauf demande explicite de Quentin.
2. **`api/_logic.js` et le bloc « 1. Logique partagée » du `<script>` de `index.html` doivent rester identiques**
   (le second est une copie du premier, sans les `export`). Si tu modifies l'un, reporte la modification dans l'autre.
3. **Le code PIN n'apparaît jamais dans le code.** Il est dans la variable d'environnement Vercel `BAR_PIN`.
   Quentin le connaît. Ne l'écris pas dans le dépôt.
4. Pas de framework ni de dépendance front. Le seul paquet npm est `@vercel/blob`. Garde ce fonctionnement simple.
5. Avant de pousser, vérifie au minimum :
   - `node --check` sur chaque fichier de `api/*.js` ;
   - la syntaxe du `<script>` de `index.html` (extrais-le dans un fichier `.js`, puis lance `node --check`) ;
   - `node build.mjs`.

## 3. Hébergement et services

Deux services seulement : **Vercel** et **GitHub**. Pas de Supabase.

| Quoi | Où |
|---|---|
| Code | GitHub, dépôt **Prend1doliprane/Le-bar**. Chaque push sur `main` redéploie le site automatiquement (si le projet Vercel est bien relié à ce dépôt dans Settings → Git). |
| Hébergement | Vercel, équipe **we-caps** (`team_8TQD2t5e7nMdi6pXaxTHNEkd`), projet **le-bar** (`prj_sAv2EgOu8UsDV8hhAf9NMKdGWKmS`, recréé le 5 déc. 2026 ; l'ancien `prj_c4AI8…` a été supprimé). Node 22.x, fonctions en région `cdg1` (Paris). |
| Données | Vercel Blob, store privé **le-bar-data** (`store_PLyThueEtsHnN2hs`). Un seul fichier : `bar/state.json`. |
| Variables d'env. | `BAR_PIN` (le code barman, sensible), `BLOB_STORE_ID` + `BLOB_WEBHOOK_PUBLIC_KEY` (ajoutées en connectant le store au projet : @vercel/blob s'authentifie alors par OIDC, sans `BLOB_READ_WRITE_TOKEN`). |

`vercel.json` contient `buildCommand: node build.mjs` et `outputDirectory: public`. `build.mjs` copie simplement
`index.html` dans `public/`. Les fichiers de `api/` deviennent des fonctions serverless : `/api/menu`, `/api/order` et `/api/admin`.
Les fichiers dont le nom commence par `_` ne sont pas exposés : ce sont des modules internes.

Protection Vercel : seuls les déploiements *preview* sont protégés. La production est publique, et c'est voulu
pour que les invités puissent voir la carte.

## 4. Fichiers

```
index.html       Toute la page : HTML, CSS et JS (carte + espace barman). Plan détaillé en tête du <script>.
build.mjs        Copie index.html -> public/index.html (étape de build Vercel).
vercel.json      Config de build.
package.json     Dépendance @vercel/blob, Node 22.
api/menu.js      GET : carte publique (publicMenu). ?orders=id1,id2 ajoute le statut des commandes de l'invité.
api/order.js     POST public : un invité passe (add) ou annule (cancel) une commande en mode soirée. Garde-fous en tête du fichier.
api/admin.js     POST : toutes les actions barman, protégées par le PIN. La liste est en tête du fichier.
api/_orders.js   Outils commandes (rid, trimOrders), partagés par admin.js et order.js.
api/_logic.js    Règles métier : disponibilité, doses, déductions. Copié dans index.html.
api/_store.js    Lecture et écriture de bar/state.json dans Vercel Blob (+ mutate() : lecture/modif/écriture avec 4 essais).
api/_seed.js     Données de départ, utilisées seulement si le Blob est vide.
```

## 5. Modèle de données (`bar/state.json`)

```js
{
  ingredients: {
    "<id>": {
      name: "Gin",
      cat: "Alcool",          // 'Alcool'|'Liqueur'|'Sirop'|'Bitters'|'Frais'|'Soda' (ordre d'affichage = CATS)
      unit: "cl",             // 'cl'|'pièce'|'g'|'trait'
      stock: 45,              // quantité restante dans l'unité ; null = "non suivi" (toujours considéré dispo)
      alert: null,            // seuil "Bas" (optionnel)
      bottle: 70,             // taille d'une bouteille/d'un lot -> bouton "+ bouteille" dans Stock et Courses
      perUnit: null,          // pour unit 'pièce' : cl de jus par pièce (citron jaune 3, citron vert 2.5, œuf 3)
      source: "Acheter",      // 'Acheter'|'Maison'|'Acheter ou maison' -> section de l'onglet Courses
      subs: ["aquafaba"],     // remplaçants acceptés (ids)
      silentSub: false,       // true = ce remplaçant n'est pas affiché dans le nom ("Jus de citron" et non "... ou jus en bouteille")
      note: "",
      order: 0
    }
  },
  cocktails: {
    "<id>": {
      name: "Whisky sour",
      family: "Whisky & co",  // une valeur de FAM : Gin, Rhum, Vodka, Cachaça, Tequila, Whisky & co, Shooters, Sans alcool
      kind: "classique",      // 'classique' | 'creation' (création maison -> badge étoile + nom du créateur)
      creator: "",            // obligatoire si kind='creation'
      items: [                // lignes de recette
        { ing: "whisky", dose: "4 cl" },
        { ing: "citron-jaune", dose: "2 cl", label: "Jus de citron" },  // label = nom affiché à la place du nom d'ingrédient
        { ing: "angostura", dose: "2 dash", optional: true }            // optional = "facultatif"
      ],
      method: "",             // texte libre (préparation)
      onMenu: true,           // visible sur la carte publique
      served: 0,              // compteur de services (depuis toujours)
      order: 18,
      color: "",              // facultatif : "#rrggbb" (une des couleurs PAL de index.html) ; vide = couleur auto d'après l'id
      glass: ""               // facultatif : coupe|martini|highball|rocks|shot|tiki ; vide = d'après la famille (GLASS_BY_FAM)
    }
  },
  settings: {
    hideOut: false,           // true = la carte publique cache les cocktails indisponibles (sinon : "Épuisé ce soir")
    party: { on: true, start: 1796500000000 }  // mode soirée ouvert (on:false quand fermé)
  },
  orders: [                   // commandes des invités (toutes les 'new' + les 150 dernières traitées)
    { id: "mxar…", c: "mai-tai", n: "Mai tai", g: "Léa", note: "sans glace", at: 1796…, st: "new" }  // st: new|done|cancelled, done: date, byGuest: annulée par l'invité
  ],
  log: [                      // journal des services, 1 ligne par cocktail servi (1500 max) -> onglet Stats
    { id: "…", at: 1796…, c: "mai-tai", n: "Mai tai", d: { "rhum-ambre": 3 }, g: "Léa" }  // d = quantités déduites, g = invité si commande
  ],
  parties: [ { start: 1796…, end: 1796… } ],  // soirées terminées (60 max) -> périodes de l'onglet Stats
  updatedAt: 1796397366462
}
```

Ids : minuscules, chiffres et tirets (`/^[a-z0-9][a-z0-9-]{0,60}$/`). Les nouveaux ids créés depuis l'appli
reçoivent un suffixe aléatoire (`slug()`).

### Ingrédients particuliers
- `citron-jaune` (pièce, perUnit 3) a pour remplaçant `jus-citron` (« Jus de citron en bouteille », cl,
  bouteille de 100 cl). Ce remplaçant est en `silentSub` : invisible dans le nom, mais proposé au service.
- `oeuf` (pièce, perUnit 3) et `aquafaba` (cl) se remplacent mutuellement : `subs` est réciproque.
- `angostura` et `bitter-cerise` : unité `trait`, `bottle` 100 (1 bouteille de 100 ml ≈ 100 traits).
  Dans les recettes (whisky-sour, old-fashioned, thynthyn), ils sont **facultatifs**, car Quentin n'en avait
  pas encore au départ.

## 6. Règles métier

- **Doses** (`useOf`) :
  - `cl` : « 4 cl » → 4. « Top », « À l'œil » → non chiffrable, donc rien n'est déduit.
  - `trait` : « 2 dash » ou « 2 traits » → 2.
  - `pièce` : « 2 » → 2 pièces, ou « 3 cl » → 3 / perUnit.
  - `g` : jamais déduit automatiquement.
- **Disponible** : tous les ingrédients **obligatoires** ont un candidat (l'ingrédient ou un `subs`) en quantité suffisante.
  Les facultatifs ne bloquent jamais.
- **Servir** (onglet Barman) :
  1. `askChoices` ouvre une fenêtre si besoin :
     - une ligne obligatoire a plusieurs candidats en stock (citron frais ou jus en bouteille, œuf ou aquafaba) ;
     - une ligne facultative a un ingrédient suivi en stock : choix « l'ingrédient » (coché par défaut) ou « Pas mis ».
  2. Envoie l'action `serve` avec `choices = {indexDeLigne: idIngrédient}`. Une ligne facultative absente de choices
     n'est pas déduite.
  3. S'il manque des ingrédients, le serveur répond `needConfirm`. On demande « Servir quand même ? », puis
     on renvoie avec `force: true`.
  4. Un toast « Annuler » permet de renvoyer `unserve` avec les quantités déduites.
- **Courses** : ingrédients en rupture ou bas, rangés en « À acheter » et « À préparer maison » selon `source`.
  Le bouton ajoute `bottle`.
- **Carte publique** : `publicMenu` n'expose ni les stocks ni les doses. Les « Créations maison » forment une
  section à part, avec badge et créateur. La page se rafraîchit toutes les 15 s.
- **Mode soirée** (onglet Commandes) :
  - « Ouvrir la soirée » (action `party`) : `publicMenu` renvoie `party:true`, la carte affiche « Commander ».
  - L'invité donne son prénom (+ précision facultative) → `POST /api/order`. Refusé si soirée fermée, cocktail
    hors carte, sans prénom, 3 commandes en attente pour ce prénom, ou 40 en attente au total.
    Un cocktail **indisponible peut être commandé** (demande de Quentin) : sa carte garde sa couleur, affiche
    « Il se peut que ce cocktail soit indisponible », la fenêtre de commande prévient l'invité, et la commande
    porte `maybe:true` ; le barman voit « Manque : … » et décide de servir ou refuser.
    **Une commande ne touche jamais au stock.**
  - Le téléphone de l'invité garde ses ids (localStorage `bar-orders`) et suit le statut via `/api/menu?orders=` :
    bandeau « Mes commandes » (En préparation / Prêt ! / Annulée), il peut annuler tant que c'est en attente.
  - Le barman rafraîchit toutes les 5 s pendant une soirée : nouvelle commande = sonnerie, vibration, toast,
    badge et compteur dans le titre de l'onglet. L'écran reste allumé (Wake Lock) sur l'onglet Commandes.
  - « Servir » une commande = le service normal (`serve` avec `orderId`) : stock déduit, commande « servie ».
    « Refuser » = action `order` status `cancelled` (toast Annuler pour la remettre en attente).
  - « Fermer la soirée » range la soirée dans `parties` et refuse les commandes encore en attente.
- **Stats** : calculées dans le navigateur à partir de `log` (et de `served` pour « Depuis toujours », car le
  journal n'existe que depuis déc. 2026). Périodes : soirée en cours, soirées passées, depuis toujours.
  Affiche : nombre servi, invités, alcool versé (cl des catégories Alcool + Liqueur), classement, consommation
  par ingrédient (≈ bouteilles), détail par invité. Annuler un service retire sa ligne du journal.
  Bouton **Corriger** : +/− par cocktail et « Ajouter un cocktail servi » (action `stat`). Ne touche jamais au
  stock. Sur une période : ajoute une ligne `manual:true` au journal (sans quantités) ou retire la dernière ligne
  de ce cocktail (les manuelles d'abord), et ajuste `served`. Sur « Depuis toujours » : ajuste seulement `served`.
- **Charte graphique** : thème sombre « bar chic » sur TOUTES les pages (classe `body.night` fixe, variables CSS
  dans `:root`) : fond presque noir, or `#D8B26E`, titres en Cormorant Garamond, texte en Inter.
  N'écris plus de couleurs claires en dur (`#fff`…) : utilise les variables (`--card`, `--field`, `--raise`, `--on`…).
- **Carte publique** : Chaque cocktail a un
  verre dessiné (SVG) rempli de sa couleur. Barre de familles collante pour sauter d'une section à l'autre.
- **Concurrence** : `admin.js` lit l'état et son etag, applique l'action, puis écrit avec `ifMatch`. En cas de
  conflit, il réessaie (4 fois au maximum, et le 4e essai écrit en force). L'etag vient de `head()`, pas de `get()`
  (bug corrigé : celui de `get()` faisait échouer toutes les écritures).

## 7. Modifier les données (sans toucher aux stocks)

Modifier `_seed.js` **ne change rien** en ligne. Pour changer des recettes ou des ingrédients en masse
(ajouter des cocktails, changer une unité, rendre un ingrédient obligatoire, etc.) :

1. Crée temporairement `api/migrate.js`, une fonction GET protégée par une **clé secrète aléatoire** passée
   en `?key=`. Elle doit :
   - faire `load()`, puis appliquer un `patch(state)` **idempotent** qui ne touche que les champs voulus,
     **jamais `stock`** ;
   - faire `save(state, etag, attempt===3)` dans une boucle de 4 essais (même schéma que `admin.js`) ;
   - renvoyer un log de ce qui a changé.
   Prévois un mode `?dry=1` qui affiche l'état visé sans rien écrire.
2. Pousse, attends le déploiement, appelle l'URL une fois (dry, puis réel) et vérifie le log.
3. **Supprime `api/migrate.js`** et repousse. Vérifie que l'URL répond 404.

Pour un petit changement, Quentin peut aussi passer par l'onglet Édition ou Stock de l'appli.

## 8. Déployer

- Normalement : commit puis push sur `main`. Vercel construit et met en production tout seul.
- Vérifier : le déploiement est READY, `GET /api/menu` répond 200, et la page se charge.
- Le PIN peut être changé dans les variables d'environnement Vercel du projet, puis il faut redéployer.

## 9. Historique des décisions

- Une première version tournait comme artefact Claude. Elle est abandonnée, car les invités sans compte Claude
  ne pouvaient pas voir la carte. Les anciens artefacts (appli, tableau à cocher, carte et fiches recettes en
  design) ne sont **plus synchronisés** : seule le-bar.vercel.app compte.
- Ajouts successifs :
  - cocktails « Création maison » avec créateur ;
  - « option » renommé en « facultatif » ;
  - création d'un ingrédient directement depuis l'éditeur de cocktail ;
  - œuf et aquafaba interchangeables ;
  - jus de citron en bouteille ;
  - choix de l'alternative au moment de servir ;
  - catégorie **Shooters** (mini-guinness, b-52-maison, kamikaze, lemon-drop, tequila-paf, mango-fire) ;
  - bitters facultatifs, puis bouton « + bouteille 100 ml » ;
  - choix « Pas mis » pour les facultatifs au service.
- Déc. 2026 : carte en thème sombre avec couleur + verre par cocktail, mode soirée (commandes des invités),
  onglet Stats (journal des services). Pas de vraies photos : un verre coloré par cocktail suffit, sans stockage d'images.
- Jusqu'à décembre 2026, le site était déployé en envoyant les fichiers directement à Vercel, et `build.mjs`
  patchait `index.html` à la volée. Ces patchs sont maintenant intégrés à `index.html`, et le dépôt GitHub
  est la source de vérité.

### Incident du 5 déc. 2026 (à ne pas reproduire)
L'ancien projet Vercel a été supprimé et recréé depuis un modèle. Le store Blob a survécu (les stores sont au
niveau de l'équipe), il a suffi de le reconnecter (Storage → le-bar-data → Connect Project), de remettre `BAR_PIN`,
Node 22, région cdg1, et la protection SSO sur `preview` seulement. **Si un jour le projet est recréé : reconnecter
le store existant, ne jamais en créer un nouveau** (il serait vide → `_seed.js` → stocks affichés à zéro).

## 10. Idées en attente (si Quentin les demande)

- Repasser les bitters en **obligatoire** dans whisky-sour, old-fashioned et thynthyn quand il en aura acheté
  (via une migration, section 7).
- Le `trait` est affiché au singulier dans Stock (« 98 trait ») : petite amélioration possible (les Stats l'accordent déjà).
- Vraies photos de cocktails (upload dans Vercel Blob) si Quentin le demande un jour.
