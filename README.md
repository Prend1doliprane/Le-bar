# Le Bar

Carte des cocktails pour les invités + espace barman (recettes, stock, courses, édition).

- En ligne : https://le-bar.vercel.app
- Hébergement : Vercel (projet `le-bar`, équipe we-caps)
- Données (stocks, recettes) : Vercel Blob, fichier `bar/state.json`. Elles ne sont PAS dans ce dépôt : un déploiement ne touche jamais aux stocks.
- Code PIN barman : variable d'environnement `BAR_PIN` sur Vercel (jamais dans le code).

## Structure

- `index.html` : la page (carte + espace barman)
- `build.mjs` : patchs appliqués à `index.html` au build, écrit `public/index.html`
- `serve.js` : fonction « Servir » (choix des alternatives et des ingrédients facultatifs), injectée par `build.mjs`
- `api/admin.js` : actions barman (protégées par le PIN)
- `api/menu.js` : carte publique
- `api/_logic.js` : calculs (dispo, quantités, déductions de stock)
- `api/_store.js` : lecture/écriture du stock dans Vercel Blob
- `api/_seed.js` : données de départ (utilisées seulement si le fichier de données n'existe pas)

Chaque push sur `main` redéploie le site automatiquement.
