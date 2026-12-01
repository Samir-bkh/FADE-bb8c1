# FADE Barbers, boutique en ligne

Site statique (aucune dépendance npm) + paiement Stripe via des fonctions Netlify.

- `pages/` : contenu des pages. `assets/js/products.js` : produits et prix. `assets/js/config.js` : livraison, salon, mentions.
- `assets/js/render.js` : gabarits (fiche, carte, FAQ) utilisés par le build et le navigateur.
- `node scripts/build.js` : génère `dist/`, seul dossier mis en ligne.
- `node scripts/dev.mjs` : aperçu sur http://localhost:8890. Sans `STRIPE_SECRET_KEY`, le paiement est simulé.
- `docs/guide/` : guide interne, non publié.

## Avant mise en ligne
1. `config.legal.inci` (composition) et `config.legal.mediator` (médiateur de la consommation).
2. Netlify : *Forms* → activer la détection des formulaires, redéployer, puis ajouter une notification e-mail pour `reservation` et `retractation`. Tester les deux.
3. Netlify : variable `STRIPE_SECRET_KEY`. Stripe : reçus e-mail, logo, domaine Apple Pay.
4. Répondre à chaque rétractation par un accusé de réception e-mail.
