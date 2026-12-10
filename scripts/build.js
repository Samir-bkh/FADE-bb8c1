#!/usr/bin/env node
/*
 * FADE — build sans dépendance. Assemble pages/ + catalogue dans dist/ (seul dossier publié).
 * Rien d'autre du dépôt (README, docs, scripts) n'est mis en ligne.
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const CFG = require(path.join(ROOT, "assets/js/config.js"));
const products = require(path.join(ROOT, "assets/js/products.js")).products.filter((p) => !p.hidden);
const R = require(path.join(ROOT, "assets/js/render.js"));
const SITE = (process.env.SITE_URL || CFG.siteUrl || "").replace(/\/$/, "");
const today = new Date().toISOString().slice(0, 10);
const esc = R.esc;
const pretty = (p) => p.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
const abs = (p) => `${SITE}/${p}`;
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const byId = (id) => products.find((p) => p.id === id);

fs.mkdirSync(DIST, { recursive: true });
for (const f of fs.readdirSync(DIST)) fs.rmSync(path.join(DIST, f), { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "manifest.webmanifest"), path.join(DIST, "manifest.webmanifest"));
const PAGE_LINK = /(href=")(?!https?:|mailto:|tel:|#|\/\/)([\w-]+)\.html(?=[#"?])/g;
// Produits en rupture de stock (soldOut: true dans products.js) : leur bouton « Ajouter » devient « Bientôt de retour » sur toutes les pages.
const OUT_IDS = require(path.join(ROOT, "assets/js/products.js")).products.filter((p) => p.soldOut).map((p) => p.id);
const soldOutButtons = (html) => OUT_IDS.reduce((h, id) => h.replace(new RegExp('<button([^>]*?)\\sdata-add="' + id + '"([^>]*)>[^<]*</button>', "g"),
  (m, a, b) => '<p class="stock-note">Rupture de stock, de retour bientôt.</p><button' + (a + b).replace(/\sdata-track="[^"]*"/g, "") + ' disabled>Bientôt de retour</button>'), html);
const write = (f, s) => fs.writeFileSync(path.join(DIST, f), f.endsWith(".html") ? soldOutButtons(s).replace(PAGE_LINK, (_, a, n) => a + (n === "index" ? "/" : n)) : s);

const LOGO = '<svg class="logo" viewBox="0 0 300 72" role="img" aria-label="FADE"><g fill="currentColor" fill-rule="evenodd"><path d="M0 0h52v12H12v19h34v11H12v30H0z"/><path d="M62 72 100 0l38 72h-14L100 26.5 76 72z"/><path d="M152 0h30a36 36 0 0 1 0 72h-30zM164 12v48h18a24 24 0 0 0 0-48z"/><path d="M232 0h68v12h-68zM232 30h68v12h-68zM232 60h68v12h-68z"/></g></svg>';
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${d}</svg>`;
const ICON = { menu: svg('<path d="M3 8h18M3 16h18"/>'), bag: svg('<path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'), close: svg('<path d="M5 5l14 14M19 5L5 19"/>') };
const NAV = [["boutique.html", "Boutique"], ["a-propos.html", "Le salon"], ["contact.html", "Contact"]];

function layout({ file, title, desc, page, main, head = "", noindex, product, image = "assets/img/og.jpg", preload = "" }) {
  const url = abs(pretty(file));
  const base = file === "404.html" ? '<base href="/">\n' : "";
  const nav = NAV.map(([h, l]) => `<a href="${h}"${h === file ? ' aria-current="page"' : ""}>${l}</a>`).join("");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
${base}<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#ffffff">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:type" content="${product ? "product" : "website"}">
<meta property="og:site_name" content="FADE Barbers">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${abs(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/img/icon-180.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preload" href="assets/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
${preload ? `<link rel="preload" href="${preload}" as="image" fetchpriority="high">\n` : ""}<link rel="stylesheet" href="assets/css/style.css">
${head}
</head>
<body data-page="${page}"${product ? ` data-product="${product}"` : ""}>
<a class="skip" href="#main">Aller au contenu</a>
<header class="site-header"><div class="wrap header-in"><button class="icon-btn menu-btn" type="button" aria-label="Ouvrir le menu">${ICON.menu}</button><a class="brand" href="index.html" aria-label="FADE, accueil">${LOGO}</a><nav class="nav" aria-label="Navigation">${nav}</nav><button class="icon-btn cart-btn" type="button" aria-label="Ouvrir le panier">${ICON.bag}<span class="cart-count" hidden>0</span></button></div></header>
<main id="main">
${main}
</main>
<footer class="site-footer"><div class="wrap foot"><div>${LOGO}<p style="margin-top:16px">${esc(CFG.salon.name)}, barbier<br>${CFG.salon.street}, ${CFG.salon.city}<br><a href="tel:+33760335510">${CFG.phone}</a></p></div><div class="foot-links"><a href="boutique.html">Boutique</a><a href="a-propos.html">Le salon</a><a href="contact.html">Contact</a><a href="contact.html#faq">Questions fréquentes</a><a href="legal.html#livraison">Livraison et retours</a><a href="retractation.html">Se rétracter</a><a href="legal.html#cgv">Conditions de vente</a><a href="legal.html#mentions">Mentions légales</a><a href="legal.html#confidentialite">Confidentialité</a><a href="https://instagram.com/${CFG.instagram}" target="_blank" rel="noopener">Instagram</a></div></div></footer>
<div class="menu layer" id="menu" role="dialog" aria-modal="true" aria-label="Menu" inert><div class="menu-top">${LOGO}<button class="icon-btn" type="button" data-close aria-label="Fermer le menu">${ICON.close}</button></div><nav>${nav}</nav><div class="menu-foot"><a href="https://instagram.com/${CFG.instagram}" target="_blank" rel="noopener">@${CFG.instagram}</a><a href="tel:+33760335510">${CFG.phone}</a></div></div>
<div class="scrim"></div>
<aside class="drawer layer" id="cart-drawer" role="dialog" aria-modal="true" aria-label="Panier" inert><div class="drawer-head"><h2>Panier</h2><button class="icon-btn" type="button" data-close aria-label="Fermer le panier">${ICON.close}</button></div><div class="drawer-body" id="drawer-body"></div><div class="drawer-foot" id="drawer-foot"></div></aside>
<script src="assets/js/config.js" defer></script>
<script src="assets/js/products.js" defer></script>
<script src="assets/js/render.js" defer></script>
<script src="assets/js/app.js" defer></script>
</body>
</html>
`;
}

const card = (p) => R.card(p, CFG);
// Total annoncé avant le paiement : pas de mauvaise surprise sur la page Stripe.
const livre = (p) => {
  const s = CFG.shipping.find((x) => x.id === "livraison");
  const sc = CFG.shipPrice(s, [p], p.price), relais = CFG.shipping.find((x) => x.relay);
  if (!sc) return "Livraison offerte en France";
  return `+ ${relais ? R.money(CFG.shipPrice(relais, [p], p.price)) + " en point relais, " : ""}${R.money(sc)} à domicile, ou retrait gratuit`;
};
const fill = (s) => s
  .replace(/{{rating}}/g, R.rating(CFG)).replace(/{{compare}}/g, R.compare()).replace(/{{tests}}/g, R.tests()).replace(/{{faq}}/g, R.faq(R.FAQ)).replace(/{{faq:(\d+)}}/g, (_, n) => R.faq(R.FAQ.slice(0, +n)))
  .replace(/{{golfes}}/g, R.golfes()).replace(/{{zigzag}}/g, R.zigzag()).replace(/{{story:(\w+)}}/g, (_, n) => R.story(n))
  .replace(/{{livre:([\w-]+)}}/g, (_, id) => livre(byId(id)))
  .replace(/{{cards}}/g, products.filter((p) => !p.pro).map(card).join("")).replace(/{{cardsall}}/g, products.map(card).join(""))
  .replace(/{{price:([\w-]+)}}/g, (_, id) => R.money(byId(id).price)).replace(/{{pricehtml:([\w-]+)}}/g, (_, id) => R.price(byId(id)))
  .replace(/{{clip:([\w-]+)}}/g, (_, n) => R.clip(n, { demo: "Application à l'airbrush", "test-serviette": "Frotté à la serviette", "test-brosse": "Brossé" }[n] || ""))
  .replace(/{{note}}/g, CFG.salon.rating).replace(/{{avis}}/g, CFG.salon.reviews)
  .replace(/{{planity}}/g, CFG.salon.planity).replace(/{{maps}}/g, CFG.salon.maps)
  .replace(/{{legal:(\w+)}}/g, (_, k) => esc(CFG.legal[k])).replace(/{{mediator}}/g, CFG.legal.mediator ? " Médiateur : " + esc(CFG.legal.mediator) : "");

/* Pages fixes */
const PAGES = {
  "index.html": ["home", "FADE Barbers : combler les golfes et redessiner le contour", "La coloration noire des barbiers : golfes comblés, contour net, barbe densifiée. Sans greffe, effet temporaire. Livraison offerte dès 115 €."],
  "boutique.html": ["shop", "Boutique FADE : kit airbrush et coloration barbe", "Kit airbrush, airbrush sans fil et coloration noire pour barbe et contours. Livraison offerte dès 115 €, retrait gratuit à Annemasse."],
  "a-propos.html": ["about", "Le salon derrière FADE, Annemasse", "FADE est la marque de Je suis passé chez Souf, barbier à Annemasse."],
  "contact.html": ["contact", "Contact et questions fréquentes, FADE", "Conseil produit, suivi de commande, tarif salon. Instagram, téléphone, e-mail."],
  "legal.html": ["legal", "Informations légales, FADE", "Mentions légales, conditions de vente et confidentialité."],
  "retractation.html": ["withdraw", "Se rétracter d'une commande, FADE", "Exercez votre droit de rétractation de 14 jours.", true],
  "merci.html": ["thanks", "Merci, FADE", "Confirmation de commande.", true],
  "404.html": ["404", "Page introuvable, FADE", "Page introuvable.", true]
};
for (const [file, [page, title, desc, noindex]] of Object.entries(PAGES)) {
  let head = "", preload = "";
  if (page === "home") {
    preload = "assets/img/m/poster-golfes.webp";
    head = ld({ "@context": "https://schema.org", "@graph": [
      { "@type": "Organization", "@id": `${SITE}/#org`, name: "FADE Barbers", url: `${SITE}/`, logo: abs("assets/img/icon-512.png"), telephone: "+33760335510", address: { "@type": "PostalAddress", streetAddress: CFG.salon.street, postalCode: "74100", addressLocality: "Annemasse", addressCountry: "FR" }, sameAs: [`https://www.instagram.com/${CFG.instagram}/`] },
      { "@type": "WebSite", name: "FADE Barbers", url: `${SITE}/`, inLanguage: "fr-FR", publisher: { "@id": `${SITE}/#org` } }
    ] });
  }
  write(file, layout({ file, title, desc, page, noindex, head, preload, main: fill(fs.readFileSync(path.join(ROOT, "pages", file), "utf8")) }));
}

/* Fiches produit */
const ship = CFG.shipping.find((s) => s.id === "livraison");
for (const p of products) {
  const file = `produit-${p.id}.html`;
  const schema = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, sku: p.id, description: p.desc, image: p.images.map(abs),
    brand: { "@type": "Brand", name: "FADE Barbers" },
    offers: {
      "@type": "Offer", url: abs(pretty(file)), priceCurrency: "EUR", price: p.price.toFixed(2), availability: p.soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock", itemCondition: "https://schema.org/NewCondition",
      shippingDetails: { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: String(CFG.shipPrice(ship, [p], p.price)), currency: "EUR" }, shippingDestination: { "@type": "DefinedRegion", addressCountry: "FR" }, deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 2, unitCode: "DAY" }, transitTime: { "@type": "QuantitativeValue", minValue: 2, maxValue: 4, unitCode: "DAY" } } },
      hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", applicableCountry: "FR", returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 14, returnMethod: "https://schema.org/ReturnByMail", returnFees: "https://schema.org/ReturnShippingFees" }
    }
  };
  write(file, layout({
    file, page: "product", product: p.id, image: p.image, preload: p.image,
    title: `${p.name} : ${R.money(p.price)}, FADE Barbers`, desc: `${p.promise} ${p.desc}`.slice(0, 160),
    head: ld(schema), main: `<div class="wrap">${R.product(p, products, CFG)}`.replace('</div></div></div><section class="band band--dark">', '</div></div></div></div><section class="band band--dark">')
  }));
}
/* Anciens liens */
write("_redirects", "/produit.html /boutique.html 301\n/commande.html /boutique.html 301\n" + require(path.join(ROOT, "assets/js/products.js")).products.filter((p) => p.hidden).map((p) => `/produit-${p.id}.html /boutique.html 302\n`).join(""));
/* En-têtes de sécurité pour Cloudflare (Netlify lit netlify.toml) */
const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
const hdr = (k) => (toml.match(new RegExp(k + ' = "((?:[^"\\\\]|\\\\.)*)"')) || [])[1].replace(/\\"/g, '"');
write("_headers", "/*\n" + ["Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy", "Content-Security-Policy"].map((k) => `  ${k}: ${hdr(k)}`).join("\n") +
  "\n/assets/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/assets/img/*\n  Cache-Control: public, max-age=604800\n/assets/video/*\n  Cache-Control: public, max-age=604800\n" +
  "/commandes\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n/commandes.html\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n");
/* Page privée des commandes (pour l'expédition) : hors menu, hors sitemap, protégée par code côté serveur. */
fs.copyFileSync(path.join(ROOT, "admin/commandes.html"), path.join(DIST, "commandes.html"));
fs.copyFileSync(path.join(ROOT, "admin/commandes.webmanifest"), path.join(DIST, "commandes.webmanifest"));

const urls = ["index.html", "boutique.html", "a-propos.html", "contact.html", "legal.html"].concat(products.map((p) => `produit-${p.id}.html`)).map((p) => abs(pretty(p)));
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /commandes\n\nSitemap: ${SITE}/sitemap.xml\n`);
/* Numéro de version sur le style et les scripts : après une mise en ligne, aucun téléphone ne garde l'ancien code. */
const hash = require("crypto").createHash("sha1");
const CODE = ["assets/css/style.css", "assets/js/config.js", "assets/js/products.js", "assets/js/render.js", "assets/js/app.js", "assets/js/commandes.js"];
CODE.forEach((f) => hash.update(fs.readFileSync(path.join(DIST, f))));
const ver = hash.digest("hex").slice(0, 8);
for (const f of fs.readdirSync(DIST).filter((n) => n.endsWith(".html"))) {
  let html = fs.readFileSync(path.join(DIST, f), "utf8");
  CODE.forEach((a) => { html = html.split(`${a}"`).join(`${a}?v=${ver}"`); });
  fs.writeFileSync(path.join(DIST, f), html);
}
const left = fs.readdirSync(DIST).filter((f) => f.endsWith(".html")).filter((f) => /{{/.test(fs.readFileSync(path.join(DIST, f), "utf8")));
if (left.length) { console.error("Gabarit non remplacé dans : " + left.join(", ")); process.exit(1); }
for (const k of ["mediator", "inci"]) if (!CFG.legal[k]) console.warn(`À compléter avant mise en ligne : config.legal.${k}`);
console.log(`FADE build OK : ${products.length} produits, ${SITE}`);
