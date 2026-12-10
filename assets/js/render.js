/* FADE — gabarits partagés : le build les pré-rend en HTML, le navigateur n'a plus qu'à les rendre interactifs. */
(function (g) {
  var fmt = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  var fmt0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  function money(n) { return (n % 1 ? fmt : fmt0).format(n); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function shipLine(p, CFG) {
    // Même calcul que le panier (CFG.shipPrice) : point relais, puis domicile (6,99 € avec un airbrush ou un kit).
    var dom = CFG.shipping.filter(function (x) { return x.id === "livraison"; })[0], rel = CFG.shipping.filter(function (x) { return x.relay; })[0];
    var d = CFG.shipPrice(dom, [p], p.price);
    if (!d) return "Livraison offerte en France";
    return "+ " + (rel ? money(CFG.shipPrice(rel, [p], p.price)) + " en point relais, " : "") + money(d) + " à domicile, ou retrait gratuit au salon";
  }
  function price(p) { return '<span class="price">' + money(p.price) + (p.compareAt ? ' <s>' + money(p.compareAt) + "</s>" : "") + "</span>"; }

  function card(p, CFG) {
    var url = "produit-" + p.id;
    return '<article class="card"><a class="card-media" href="' + url + '"><img src="' + p.image + '" alt="' + esc(p.name) + '" width="600" height="600" loading="lazy" decoding="async">' +
      (p.soldOut ? '<span class="tag tag--out">Rupture de stock</span>' : p.badge ? '<span class="tag">' + esc(p.badge) + "</span>" : "") + "</a>" +
      '<div class="card-body"><h3><a href="' + url + '">' + esc(p.name) + "</a></h3><p>" + esc(p.size) + "</p>" +
      '<div class="card-buy">' + price(p) + (p.soldOut ? '<button class="btn btn--sm" type="button" disabled>Bientôt de retour</button>' : '<button class="btn btn--sm" type="button" data-add="' + p.id + '" aria-label="Ajouter ' + esc(p.name) + ' au panier">Ajouter</button>') + '</div></div></article>';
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

  function golfes() {
    return slider("golfes", "avant-golfes", "apres-golfes", "Avant : golfes visibles, ligne des cheveux reculée", "Après : golfes comblés et ligne des cheveux nette").replace(" data-ba ", " data-ba data-sweep ");
  }

  /* Vidéo à chapitres, façon « story » : barres de progression cliquables synchronisées */
  var STORIES = {
    preuve: { label: "Tests filmés au salon : eau, main, mouchoir", chapters: [[0, "Eau claire"], [3.9, "À la main"], [6.5, "Mouchoir"], [9.7, "Après essuyage"]] },
    gestes: { label: "Remplissage de l'aérographe avec le flacon FADE, puis application au pochoir", chapters: [[0, "Remplir"], [3.4, "Masquer"], [6.6, "Pulvériser"], [9.9, "Retirer"], [13.1, "Résultat"]] }
  };
  function story(name) {
    var s = STORIES[name];
    return '<figure class="story"><div class="story-screen"><video data-clip muted loop playsinline preload="none" poster="assets/img/m/poster-' + name + '.webp" width="540" height="676" aria-label="' + esc(s.label) + '"><source src="assets/video/' + name + '.mp4" type="video/mp4"></video>' +
      '<button type="button" class="clip-btn" aria-label="Lire ou mettre en pause la vidéo"></button></div><div class="chapters">' +
      s.chapters.map(function (c, i) { return '<button type="button" data-seek="' + c[0] + '"' + (i ? "" : ' aria-current="true"') + '><i></i><span>' + esc(c[1]) + "</span></button>"; }).join("") + "</div></figure>";
  }
  /* Le trait de la marque : la ligne en escalier tracée au pochoir */
  function zigzag() {
    return '<div class="zig rv" aria-hidden="true"><svg viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M-2 12H92C130 12 150 14 190 14H262L274 46H346V30H402"/></svg></div>';
  }

  function rating(CFG) {
    var s = CFG.salon;
    return '<a class="rating" href="' + s.planity + '" target="_blank" rel="noopener"><span class="stars" aria-hidden="true">★★★★★</span><span><b>' + s.rating + "</b> sur Planity, " + s.reviews + " avis sur le salon</span></a>";
  }

  var FAQ = [
    ["Combien de temps ça tient ?", "C'est une coloration semi-permanente. Elle s'estompe au fil des lavages, en général en deux à trois semaines selon la fréquence des shampoings. Sur la peau, au niveau du contour, la tenue peut être plus courte que sur le poil."],
    ["Est-ce que ça remplace une greffe ?", "Non. C'est une coloration : elle redessine la ligne à l'œil, elle ne fait rien repousser. Son effet est temporaire."],
    ["Est-ce que ça coule avec l'eau ou la sueur ?", "Dans nos tests filmés au salon (eau claire, main, mouchoir blanc, sans shampoing), la ligne reste en place et le mouchoir garde une trace rosée très légère. Nous n'avons pas filmé de test à la transpiration."],
    ["Le pochoir est-il fourni ?", "Non. Le kit contient l'airbrush sans fil et la coloration. Une carte rigide à bord droit ou arrondi fait office de pochoir."],
    ["Est-ce que je peux le faire seul ?", "Oui. Masquez le bord avec une carte ou un pochoir, pulvérisez par petites touches et augmentez l'intensité progressivement. Le plus simple est de commencer léger."],
    ["Quelle teinte choisir ?", "La coloration existe en noir. Elle est faite pour les barbes et cheveux foncés. Si vous êtes châtain clair ou blond, écrivez-nous avant de commander."],
    ["Faut-il rincer ?", "Non. Le produit est déjà mélangé et s'applique directement, sans rinçage."],
    ["Et les allergies ?", "Comme pour toute coloration, faites un test 48 h avant chaque application et lisez l'étiquette. En cas de doute ou d'antécédent allergique, n'appliquez pas le produit."],
    ["Quand suis-je livré ?", "Expédition sous 48 h ouvrées, puis 3 à 5 jours ouvrés en France avec Mondial Relay : à domicile 5,50 € (6,99 € avec un airbrush ou un kit) ou en point relais 3,99 € (4,99 € avec un airbrush ou un kit), offerts dès 115 €. Europe : à domicile 15 €, 3 à 8 jours ouvrés. Le retrait au salon d'Annemasse est gratuit."],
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
    return '<div class="pdp"><div class="gallery">' + (p.soldOut ? '<span class="tag tag--pdp tag--out">Rupture de stock</span>' : p.badge ? '<span class="tag tag--pdp">' + esc(p.badge) + "</span>" : "") + '<div class="slides" id="slides" tabindex="0" aria-label="Photos et vidéo">' + slides.join("") + '</div><div class="dots" aria-hidden="true">' + slides.map(function (_, i) { return "<i" + (i ? "" : ' class="on"') + "></i>"; }).join("") + "</div></div>" +
      '<div class="pdp-info"><div class="pdp-head"><h1>' + esc(p.name) + '</h1>' + price(p) + "</div>" +
      '<p class="ship-line">' + shipLine(p, CFG) + "</p>" +
      '<p class="promise">' + esc(p.promise) + "</p>" +
      '<ul class="ticks">' + p.benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" +
      (p.soldOut ? '<p class="stock-note">Rupture de stock. Ce produit revient bientôt.</p>' : "") + '<div class="buy-row" id="buy-row"' + (p.soldOut ? ' hidden' : '') + '><div class="qty"><button type="button" id="q-minus" aria-label="Diminuer la quantité">−</button><output id="q-val" aria-live="polite">1</output><button type="button" id="q-plus" aria-label="Augmenter la quantité">+</button></div><button class="btn btn--buy" type="button" id="add-btn">Ajouter au panier</button></div>' +
      '<ul class="facts"><li>Expédié sous 48 h ouvrées</li><li>Carte, Apple Pay ou Google Pay</li><li>Droit de rétractation de 14 jours</li></ul>' + rating(CFG) +
      '<div class="accs"><details class="acc" open><summary>Dans la boîte</summary><ul>' + p.included.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></details>" +
      '<details class="acc"><summary>Mode d\'emploi</summary><ol>' + p.usage.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ol></details>" + inci +
      '<details class="acc"><summary>Livraison et retours</summary><p>En France avec Mondial Relay : à domicile 5,50 € (6,99 € avec un airbrush ou un kit) ou en point relais 3,99 € (4,99 € avec un airbrush ou un kit), offerts dès ' + money(CFG.freeShippingFrom) + ". Europe : à domicile 15 €. Retrait gratuit au salon d'Annemasse. 14 jours pour vous rétracter, coloration non descellée. <a href=\"legal#livraison\">Conditions complètes</a></p></details></div></div></div>" +
      '<section class="band band--dark"><div class="wrap"><h2>On a essayé de l\'enlever.</h2>' + tests() + "</div></section>" +
      (p.category === "accessoire" ? "" : '<section class="band band--dark" style="padding-top:0"><div class="wrap two"><div><h2>Sur les golfes aussi.</h2><p class="lead">Coupe au salon, puis ligne redessinée avec la coloration FADE à notre aérographe à compresseur. Faites glisser.</p></div>' + golfes() + "</div></section>") +
      '<section class="band"><div class="wrap two"><div><h2>Avant, après.</h2><p class="lead">Même client, même séance au salon. Faites glisser.</p></div>' + compare() + "</div></section>" +
      '<section class="band band--grey"><div class="wrap narrow"><h2>Vos questions</h2>' + faq(FAQ) + "</div></section>" +
      '<section class="band"><div class="wrap"><h2>À voir aussi</h2><div class="grid">' + others.map(function (x) { return card(x, CFG); }).join("") + "</div></div></section>" +
      '<div class="sticky-buy" id="sticky-buy"><div><b>' + esc(p.name) + "</b>" + price(p) + '</div>' + (p.soldOut ? '<button class="btn btn--buy" type="button" id="sb-add" disabled>Bientôt de retour</button>' : '<button class="btn btn--buy" type="button" id="sb-add">Ajouter</button>') + '</div>';
  }

  var R = { money: money, esc: esc, card: card, clip: clip, tests: tests, compare: compare, golfes: golfes, story: story, zigzag: zigzag, rating: rating, faq: faq, FAQ: FAQ, product: product, price: price, shipLine: shipLine };
  g.FADE_R = R;
  if (typeof module === "object" && module.exports) module.exports = R;
})(typeof window !== "undefined" ? window : globalThis);
