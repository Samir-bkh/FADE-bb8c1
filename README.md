# FADE Barbers, boutique en ligne

Site statique (aucune dépendance npm) + paiement Stripe. Hébergement : Cloudflare Pages (gratuit). Le code marche aussi sur Netlify.

- `pages/` : contenu des pages. `assets/js/products.js` : produits et prix. `assets/js/config.js` : livraison, salon, mentions.
- `assets/js/render.js` : gabarits (fiche, carte, FAQ) utilisés par le build et le navigateur.
- `node scripts/build.js` : génère `dist/`, seul dossier mis en ligne.
- `node scripts/dev.mjs` : aperçu sur http://localhost:8890. Sans `STRIPE_SECRET_KEY`, le paiement est simulé.
- `docs/guide/` : guide interne, non publié.

## Cloudflare Pages
- Build : `node scripts/build.js` · dossier publié : `dist` · fonctions : `functions/` (logique dans `lib/api.mjs`).
- Variables : `STRIPE_SECRET_KEY` (secrète) et `SITE_URL` (ex. https://fade-barbers.pages.dev).

## Avant mise en ligne
1. `config.legal.inci` (composition) et `config.legal.mediator` (médiateur de la consommation).
2. Stripe : reçus e-mail, logo, domaine Apple Pay.
3. Répondre à chaque rétractation (reçue par e-mail) par un accusé de réception.
