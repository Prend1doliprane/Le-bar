# Le Bar

Carte des cocktails pour les invités (avec mode soirée : les invités commandent depuis leur téléphone) + espace barman (commandes, recettes, stock, courses, stats, édition).

- En ligne : https://le-bar.vercel.app
- Hébergement : Vercel (projet `le-bar`, équipe we-caps)
- Données (stocks, recettes) : Vercel Blob, fichier `bar/state.json`. Elles ne sont PAS dans ce dépôt : un déploiement ne touche jamais aux stocks.
- Code PIN barman : variable d'environnement `BAR_PIN` sur Vercel (jamais dans le code).

## Structure

- `index.html` : la page (carte + espace barman)
- `build.mjs` : copie `index.html` dans `public/` (étape de build Vercel)
- `api/admin.js` : actions barman (protégées par le PIN)
- `api/menu.js` : carte publique (+ suivi des commandes de l'invité)
- `api/order.js` : commandes des invités en mode soirée
- `api/_orders.js` : outils pour les commandes
- `api/_logic.js` : calculs (dispo, quantités, déductions de stock)
- `api/_store.js` : lecture/écriture du stock dans Vercel Blob
- `api/_seed.js` : données de départ (utilisées seulement si le fichier de données n'existe pas)

Chaque push sur `main` redéploie le site automatiquement.

**Documentation complète (modèle de données, règles, comment modifier sans casser les stocks) : voir [CLAUDE.md](CLAUDE.md).**
