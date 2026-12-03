/* FADE — gabarits partagés : le build les pré-rend en HTML, le navigateur n'a plus qu'à les rendre interactifs. */
(function (g) {
  var fmt = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  var fmt0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  function money(n) { return (n % 1 ? fmt : fmt0).format(n); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function shipLine(p, CFG) {
    var s = CFG.shipping.filter(function (x) { return x.needsAddress; })[0];
    return p.price >= CFG.freeShippingFrom ? "Livraison offerte" : "+ " + money(s.price) + " de livraison, ou retrait gratuit au salon";
  }
  function price(p) { return '<span class="price">' + money(p.price) + (p.compareAt ? ' <s>' + money(p.compareAt) + "</s>" : "") + "</span>"; }

  function card(p, CFG) {
    var url = "produit-" + p.id + ".html";
    return '<article class="card"><a class="card-media" href="' + url + '"><img src="' + p.image + '" alt="' + esc(p.name) + '" width="600" height="600" loading="lazy" decoding="async">' +
      (p.badge ? '<span class="tag">' + esc(p.badge) + "</span>" : "") + "</a>" +
      '<div class="card-body"><h3><a href="' + url + '">' + esc(p.name) + "</a></h3><p>" + esc(p.size) + "</p>" +
      '<div class="card-buy">' + price(p) + '<button class="btn btn--sm" type="button" data-add="' + p.id + '" aria-label="Ajouter ' + esc(p.name) + ' au panier">Ajouter</button></div></div></article>';
  }

  function clip(name, label, cls) {
    return '<figure class="clip ' + (cls || "") + '"><video data-clip muted loop playsinline preload="none" poster="assets/img/m/poster-' + name + '.webp" width="540" height="960" aria-label="' + esc(label) + '"><source src="assets/video/' + name + '.mp4" type="video/mp4"></video>' +
      '<button type="button" class="clip-btn" aria-label="Lire ou mettre en pause la vidéo"></button>' + (label ? "<figcaption>" + esc(label) + "</figcaption>" : "") + "</figure>";
  }

  function tests() {
    return '<div class="rail">' + clip("test-eau", "À l'eau claire") + clip("test-serviette", "Frotté à la serviette") + clip("test-brosse", "Brossé") + "</div>" +
      '<p class="fine">Tests filmés au salon, sans shampoing. La couleur s\'estompe ensuite au fil des lavages, en général en 2 à 3 semaines.</p>';
  }

  function slider(id, av, ap, altAv, altAp, hidden) {
    return '<div class="ba" data-ba id="ba-' + id + '" style="--x:50%"' + (hidden ? " hidden" : "") + '><img src="assets/img/m/' + ap + '.webp" alt="' + altAp + '" width="900" height="1125" loading="lazy" decoding="async">' +
      '<div class="ba-top"><img src="assets/img/m/' + av + '.webp" alt="' + altAv + '" width="900" height="1125" loading="lazy" decoding="async"></div>' +
      '<span class="ba-l">Avant</span><span class="ba-r">Après</span><span class="ba-bar" aria-hidden="true"><i></i></span>' +
      '<input type="range" min="0" max="100" value="50" aria-label="Comparer avant et après, ' + id + '"></div>';
  }
  function compare() {
    return '<div class="ba-set"><div class="seg" role="group" aria-label="Choisir la comparaison"><button type="button" data-ba-tab="barbe" aria-pressed="true">Barbe</button><button type="button" data-ba-tab="coiffure" aria-pressed="false">Coiffure</button></div>' +
      slider("barbe", "avant", "apres", "Avant : barbe clairsemée sur la joue", "Après : barbe densifiée et contour net") +
      slider("coiffure", "avant-coiffure", "apres-coiffure", "Avant : tempe floue, la carte sert de pochoir", "Après : tempe nette et densifiée", true) + "</div>";
  }

  function rating(CFG) {
    var s = CFG.salon;
    return '<a class="rating" href="' + s.planity + '" target="_blank" rel="noopener"><span class="stars" aria-hidden="true">★★★★★</span><span><b>' + s.rating + "</b> sur Planity, " + s.reviews + " avis sur le salon</span></a>";
  }

  var FAQ = [
    ["Combien de temps ça tient ?", "C'est une coloration semi-permanente. Elle s'estompe au fil des lavages, en général en deux à trois semaines selon la fréquence des shampoings."],
    ["Est-ce que je peux le faire seul ?", "Oui. Masquez le bord avec une carte ou un pochoir, pulvérisez par petites touches et augmentez l'intensité progressivement. Le plus simple est de commencer léger."],
    ["Quelle teinte choisir ?", "La coloration existe en noir. Elle est faite pour les barbes et cheveux foncés. Si vous êtes châtain clair ou blond, écrivez-nous avant de commander."],
    ["Faut-il rincer ?", "Non. Le produit est déjà mélangé et s'applique directement, sans rinçage."],
    ["Et les allergies ?", "Comme pour toute coloration, faites un test 48 h avant chaque application et lisez l'étiquette. En cas de doute ou d'antécédent allergique, n'appliquez pas le produit."],
    ["Quand suis-je livré ?", "Expédition sous 48 h ouvrées, puis 2 à 4 jours ouvrés en Colissimo suivi en France métropolitaine. 5,90 €, offert dès 60 €. Le retrait au salon d'Annemasse est gratuit."],
    ["Et si je change d'avis ?", "Vous avez 14 jours après réception pour vous rétracter. Pour des raisons d'hygiène, une coloration descellée ne peut pas être reprise."]
  ];
  function faq(list) {
    return '<div class="faq">' + list.map(function (f) { return '<details class="acc"><summary>' + esc(f[0]) + "</summary><p>" + esc(f[1]) + "</p></details>"; }).join("") + "</div>";
  }

  function product(p, all, CFG) {
    var slides = p.images.map(function (src, i) {
      return '<div class="slide"><img src="' + src + '" alt="' + esc(p.name) + (i ? ", vue " + (i + 1) : "") + '" width="900" height="900"' + (i ? ' loading="lazy"' : ' fetchpriority="high"') + ' decoding="async"></div>';
    });
    slides.splice(1, 0, '<div class="slide">' + clip(p.video, "", "clip--fill") + "</div>");
    var inci = p.warning ? '<details class="acc"><summary>Composition et précautions</summary><p>' + (CFG.legal.inci ? "<b>Ingrédients :</b> " + esc(CFG.legal.inci) + "<br>" : 'La liste des ingrédients figure sur l\'étiquette. Nous vous l\'envoyons avant achat sur simple demande : <a href="mailto:' + CFG.email + '?subject=Composition%20coloration">' + CFG.email + "</a>.<br>") + esc(p.warning) + "</p></details>" : "";
    var others = all.filter(function (x) { return x.id !== p.id && !x.hidden; }).slice(0, 3);
    return '<div class="pdp"><div class="gallery">' + (p.badge ? '<span class="tag tag--pdp">' + esc(p.badge) + "</span>" : "") + '<div class="slides" id="slides" tabindex="0" aria-label="Photos et vidéo">' + slides.join("") + '</div><div class="dots" aria-hidden="true">' + slides.map(function (_, i) { return "<i" + (i ? "" : ' class="on"') + "></i>"; }).join("") + "</div></div>" +
      '<div class="pdp-info"><div class="pdp-head"><h1>' + esc(p.name) + '</h1>' + price(p) + "</div>" +
      '<p class="ship-line">' + shipLine(p, CFG) + "</p>" +
      '<p class="promise">' + esc(p.promise) + "</p>" +
      '<ul class="ticks">' + p.benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" +
      '<div class="buy-row" id="buy-row"><div class="qty"><button type="button" id="q-minus" aria-label="Diminuer la quantité">−</button><output id="q-val" aria-live="polite">1</output><button type="button" id="q-plus" aria-label="Augmenter la quantité">+</button></div><button class="btn btn--buy" type="button" id="add-btn">Ajouter au panier</button></div>' +
      '<ul class="facts"><li>Expédié sous 48 h ouvrées</li><li>Carte, Apple Pay ou Google Pay</li><li>Droit de rétractation de 14 jours</li></ul>' + rating(CFG) +
      '<div class="accs"><details class="acc" open><summary>Dans la boîte</summary><ul>' + p.included.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></details>" +
      '<details class="acc"><summary>Mode d\'emploi</summary><ol>' + p.usage.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ol></details>" + inci +
      '<details class="acc"><summary>Livraison et retours</summary><p>Colissimo suivi en France métropolitaine : 5,90 €, offert dès ' + money(CFG.freeShippingFrom) + ". Retrait gratuit au salon d'Annemasse. 14 jours pour vous rétracter, coloration non descellée. <a href=\"legal.html#livraison\">Conditions complètes</a></p></details></div></div></div>" +
      '<section class="band band--dark"><div class="wrap"><h2>On a essayé de l\'enlever.</h2>' + tests() + "</div></section>" +
      '<section class="band"><div class="wrap two"><div><h2>Avant, après.</h2><p class="lead">Même client, même séance au salon. Faites glisser.</p></div>' + compare() + "</div></section>" +
      '<section class="band band--grey"><div class="wrap narrow"><h2>Vos questions</h2>' + faq(FAQ) + "</div></section>" +
      '<section class="band"><div class="wrap"><h2>À voir aussi</h2><div class="grid">' + others.map(function (x) { return card(x, CFG); }).join("") + "</div></div></section>" +
      '<div class="sticky-buy" id="sticky-buy"><div><b>' + esc(p.name) + "</b>" + price(p) + '</div><button class="btn btn--buy" type="button" id="sb-add">Ajouter</button></div>';
  }

  var R = { money: money, esc: esc, card: card, clip: clip, tests: tests, compare: compare, rating: rating, faq: faq, FAQ: FAQ, product: product, price: price, shipLine: shipLine };
  g.FADE_R = R;
  if (typeof module === "object" && module.exports) module.exports = R;
})(typeof window !== "undefined" ? window : globalThis);
