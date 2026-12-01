/* FADE — boutique (aucune dépendance). */
(function () {
  "use strict";
  var CFG = window.FADE_CONFIG, PRODUCTS = window.FADE_PRODUCTS, R = window.FADE_R;
  var money = R.money, esc = R.esc;
  var CART_KEY = "fade_cart_v1", SHIP_KEY = "fade_ship_v1";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function store(key, val) {
    try {
      if (val === undefined) { var v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
      if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function byId(id) { return PRODUCTS.filter(function (p) { return p.id === id; })[0] || null; }

  /* ---------- statistiques (Umami, sans cookie) ---------- */
  var queue = [];
  function track(name, data) {
    if (!CFG.umamiWebsiteId) return;
    try { if (window.umami && window.umami.track) window.umami.track(name, data); else queue.push([name, data]); } catch (e) { /* jamais bloquant */ }
  }
  function loadStats() {
    if (!CFG.umamiWebsiteId || location.hostname !== new URL(CFG.siteUrl).hostname) return;
    var s = document.createElement("script");
    s.defer = true; s.src = "https://cloud.umami.is/script.js"; s.setAttribute("data-website-id", CFG.umamiWebsiteId);
    s.onload = function () { if (window.umami) queue.splice(0).forEach(function (e) { window.umami.track(e[0], e[1]); }); };
    document.head.appendChild(s);
    var marks = [30, 60, 180], visible = 0, last = Date.now();
    setInterval(function () {
      if (document.visibilityState === "visible") visible += (Date.now() - last) / 1000;
      last = Date.now();
      while (marks.length && visible >= marks[0]) track("temps-sur-page", { secondes: marks.shift(), page: location.pathname });
    }, 5000);
    var depths = [50, 90];
    addEventListener("scroll", function () {
      var h = document.documentElement, pct = (h.scrollTop + innerHeight) / h.scrollHeight * 100;
      while (depths.length && pct >= depths[0]) track("defilement", { pourcent: depths.shift(), page: location.pathname });
    }, { passive: true });
  }

  /* ---------- panier ---------- */
  var cart = (store(CART_KEY) || []).filter(function (l) { return l && byId(l.id) && l.qty > 0; });
  var shipId = store(SHIP_KEY) || "livraison";
  function ship() { return CFG.shipping.filter(function (s) { return s.id === shipId; })[0] || CFG.shipping[0]; }
  function count() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  function subtotal() { return cart.reduce(function (s, l) { return s + byId(l.id).price * l.qty; }, 0); }
  function shipCost(s, sub) { return s.price > 0 && CFG.freeShippingFrom && sub >= CFG.freeShippingFrom ? 0 : s.price; }
  function total() { return subtotal() + shipCost(ship(), subtotal()); }
  function saveCart() { store(CART_KEY, cart); renderCart(); }
  function addToCart(id, qty, silent) {
    qty = Math.max(1, qty || 1);
    var line = cart.filter(function (l) { return l.id === id; })[0], p = byId(id);
    if (line) line.qty = Math.min(99, line.qty + qty); else cart.push({ id: id, qty: qty });
    track("ajout-panier", { produit: p.name, quantite: qty, prix: p.price, page: location.pathname });
    saveCart();
    if (!silent) openCart();
  }
  function setQty(id, qty) {
    if (qty < 1) track("retrait-panier", { produit: byId(id).name });
    cart = cart.map(function (l) { return l.id === id ? { id: id, qty: Math.min(99, qty) } : l; }).filter(function (l) { return l.qty > 0; });
    saveCart();
  }

  /* Vente additionnelle : remplace l'article par le kit quand c'est plus avantageux */
  function upsell() {
    var has = function (id) { return cart.some(function (l) { return l.id === id; }); };
    if (has("kit-airbrush")) return "";
    var kit = byId("kit-airbrush"), from = has("airbrush") ? "airbrush" : has("coloration-noir") ? "coloration-noir" : null;
    if (!kit || !from) return "";
    var both = has("airbrush") && has("coloration-noir");
    var diff = both ? byId("airbrush").price + byId("coloration-noir").price - kit.price : kit.price - byId(from).price;
    var txt = both ? "Le kit contient les deux : économisez " + money(diff) + "." : from === "airbrush" ? "L'airbrush s'utilise avec la coloration. Prenez le kit : + " + money(diff) + "." : "Avec l'airbrush, c'est plus régulier. Passez au kit : + " + money(diff) + ".";
    return '<div class="upsell"><img src="' + kit.image + '" alt="" width="64" height="64"><p>' + txt + '</p><button type="button" class="btn btn--sm" data-upsell="' + (both ? "both" : from) + '">Prendre le kit</button></div>';
  }
  function meter(sub) {
    if (shipId === "retrait") return "";
    var left = CFG.freeShippingFrom - sub;
    return '<div class="meter"><span>' + (left > 0 ? "Plus que <b>" + money(left) + "</b> pour la livraison offerte" : "<b>Livraison offerte</b>") + '</span><div><i style="width:' + Math.min(100, sub / CFG.freeShippingFrom * 100).toFixed(0) + '%"></i></div></div>';
  }
  function renderCart() {
    var n = count(), body = $("#drawer-body"), foot = $("#drawer-foot");
    $$(".cart-count").forEach(function (c) { c.textContent = n; c.hidden = !n; });
    var cb = $(".cart-btn"); if (cb) cb.setAttribute("aria-label", "Ouvrir le panier, " + n + " article" + (n > 1 ? "s" : ""));
    if (!body) return;
    foot.hidden = !n;
    if (!n) {
      body.innerHTML = '<div class="empty"><p>Votre panier est vide.</p><a class="btn" href="produit-kit-airbrush.html">Voir le kit</a></div>';
    } else {
      var sub = subtotal(), s = ship(), sc = shipCost(s, sub);
      body.innerHTML = meter(sub) + cart.map(function (l) {
        var p = byId(l.id);
        return '<div class="line"><img src="' + p.image + '" alt="" width="80" height="80"><div><div class="line-top"><a href="produit-' + p.id + '.html">' + esc(p.name) + "</a><b>" + money(p.price * l.qty) + "</b></div>" +
          '<div class="line-act"><div class="qty qty--sm"><button type="button" data-q="-1" data-id="' + p.id + '" aria-label="Diminuer">−</button><output>' + l.qty + '</output><button type="button" data-q="1" data-id="' + p.id + '" aria-label="Augmenter">+</button></div><button type="button" class="remove" data-remove="' + p.id + '">Retirer</button></div></div></div>';
      }).join("") + upsell();
      foot.innerHTML = '<div class="ship-pick" role="radiogroup" aria-label="Mode de réception">' + CFG.shipping.map(function (x) {
        var c = shipCost(x, sub);
        return '<label><input type="radio" name="ship" value="' + x.id + '"' + (x.id === s.id ? " checked" : "") + '><span><b>' + esc(x.label) + "</b><small>" + esc(x.desc) + "</small></span><em>" + (c ? money(c) : x.id === "retrait" ? "Gratuit" : "Offerte") + "</em></label>";
      }).join("") + "</div>" +
        '<p class="status-line err" id="pay-status" role="alert" hidden></p>' +
        '<button class="btn btn--buy btn--block" type="button" id="pay-btn">Payer ' + money(sub + sc) + "</button>" +
        '<p class="pay-note">Apple Pay, Google Pay ou carte, sur la page sécurisée Stripe. En payant, vous acceptez les <a href="legal.html#cgv">conditions de vente</a>.</p>' +
        (s.id === "retrait" ? '<a class="pay-alt" href="commande.html">Réserver et payer au salon</a>' : "");
    }
    document.dispatchEvent(new CustomEvent("cart"));
  }
  function pay() {
    var btn = $("#pay-btn"), msg = $("#pay-status"), label = btn.textContent;
    btn.disabled = true; btn.textContent = "Ouverture du paiement…"; msg.hidden = true;
    track("validation-commande", { paiement: "carte", livraison: shipId, articles: count(), montant: total() });
    fetch("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ items: cart, shipping: shipId })
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.url) throw new Error(j.error || ""); return j; }); })
      .then(function (j) { location.href = j.url; })
      .catch(function () {
        btn.disabled = false; btn.textContent = label; msg.hidden = false;
        msg.textContent = "Le paiement n'a pas pu s'ouvrir. Vérifiez votre connexion et réessayez, ou appelez-nous au " + CFG.phone + ".";
        track("erreur-paiement", {});
      });
  }

  /* ---------- tiroir et menu ---------- */
  var lastFocus;
  function openLayer(el) {
    lastFocus = document.activeElement;
    el.classList.add("open"); el.inert = false; document.documentElement.classList.add("locked");
    setTimeout(function () { var c = $("[data-close]", el); if (c) c.focus({ preventScroll: true }); }, 60);
  }
  function closeLayers() {
    var any = false;
    $$(".layer.open").forEach(function (el) { el.classList.remove("open"); el.inert = true; any = true; });
    $(".scrim").classList.remove("open"); document.documentElement.classList.remove("locked");
    if (any && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function openCart() {
    var d = $("#cart-drawer"); if (d.classList.contains("open")) return;
    $(".scrim").classList.add("open"); openLayer(d);
    track("ouverture-panier", { articles: count(), montant: subtotal() });
  }
  function bindChrome() {
    $(".menu-btn").addEventListener("click", function () { openLayer($("#menu")); });
    $(".cart-btn").addEventListener("click", openCart);
    $(".scrim").addEventListener("click", closeLayers);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLayers(); });
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-close],[data-add],[data-q],[data-remove],[data-upsell],#pay-btn,[data-track]");
      if (!t) return;
      var d = t.dataset;
      if ("close" in d) closeLayers();
      else if (d.add) addToCart(d.add, 1);
      else if (d.q) { var l = cart.filter(function (x) { return x.id === d.id; })[0]; if (l) setQty(d.id, l.qty + (+d.q)); }
      else if (d.remove) setQty(d.remove, 0);
      else if (d.upsell) {
        var rm = d.upsell === "both" ? ["airbrush", "coloration-noir"] : [d.upsell];
        cart = cart.map(function (x) { return rm.indexOf(x.id) > -1 ? { id: x.id, qty: x.qty - 1 } : x; }).filter(function (x) { return x.qty > 0; });
        track("passage-kit", { depuis: d.upsell }); addToCart("kit-airbrush", 1, true);
      }
      else if (t.id === "pay-btn") pay();
      else if (d.track) track(d.track, { page: location.pathname });
    });
    document.addEventListener("change", function (e) {
      if (e.target.name === "ship") { shipId = e.target.value; store(SHIP_KEY, shipId); renderCart(); var r = $('input[name="ship"]:checked'); if (r) r.focus({ preventScroll: true }); }
    });
  }

  /* ---------- vidéos : lues seulement quand elles sont visibles ---------- */
  function bindClips() {
    var calm = matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData);
    var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting && !v.dataset.stop) { var pr = v.play(); if (pr) pr.catch(function () {}); } else v.pause();
      });
    }, { threshold: .35 }) : null;
    $$("video[data-clip]").forEach(function (v) {
      var box = v.closest(".clip, .hero"), b = $(".clip-btn", box);
      v.muted = true;
      if (calm) v.dataset.stop = "1";
      function sync() { box.classList.toggle("playing", !v.paused); }
      v.addEventListener("play", sync); v.addEventListener("pause", sync);
      if (b) b.addEventListener("click", function () {
        if (v.paused) { delete v.dataset.stop; v.play(); } else { v.dataset.stop = "1"; v.pause(); }
      });
      if (io) io.observe(v);
    });
  }

  /* ---------- curseur avant / après ---------- */
  function bindCompare() {
    $$("[data-ba-tab]").forEach(function (t) {
      t.addEventListener("click", function () {
        var set = t.closest(".ba-set");
        $$("[data-ba-tab]", set).forEach(function (x) { x.setAttribute("aria-pressed", String(x === t)); });
        $$("[data-ba]", set).forEach(function (b) { b.hidden = b.id !== "ba-" + t.dataset.baTab; });
        track("avant-apres-onglet", { vue: t.dataset.baTab });
      });
    });
    $$("[data-ba]").forEach(function (box) {
      var range = $("input", box), down = false, used = false;
      function set(v) { v = Math.max(0, Math.min(100, v)); box.style.setProperty("--x", v + "%"); range.value = v; if (!used) { used = true; track("avant-apres", { page: location.pathname }); } }
      function move(e) { var r = box.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); }
      box.addEventListener("pointerdown", function (e) { down = true; box.setPointerCapture(e.pointerId); move(e); });
      box.addEventListener("pointermove", function (e) { if (down) move(e); });
      ["pointerup", "pointercancel"].forEach(function (n) { box.addEventListener(n, function () { down = false; }); });
      range.addEventListener("input", function () { set(+range.value); });
    });
  }

  /* ---------- pages ---------- */
  var pages = {};
  pages.product = function () {
    var p = byId(document.body.dataset.product), qty = 1;
    if (!p) return;
    track("vue-produit", { produit: p.name, prix: p.price });
    function setQ(v) { qty = Math.max(1, Math.min(99, v)); $("#q-val").textContent = qty; }
    $("#q-minus").onclick = function () { setQ(qty - 1); };
    $("#q-plus").onclick = function () { setQ(qty + 1); };
    $("#add-btn").onclick = function () { addToCart(p.id, qty); setQ(1); };
    $("#sb-add").onclick = function () { addToCart(p.id, 1); };
    var sl = $("#slides"), dots = $$(".dots i");
    sl.addEventListener("scroll", function () { var i = Math.round(sl.scrollLeft / sl.clientWidth); dots.forEach(function (d, k) { d.classList.toggle("on", k === i); }); }, { passive: true });
    dots.forEach(function (d, i) { d.onclick = function () { sl.scrollTo({ left: i * sl.clientWidth, behavior: "smooth" }); }; });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { $("#sticky-buy").classList.toggle("show", !en[0].isIntersecting && en[0].boundingClientRect.top < 0); }).observe($("#buy-row"));
  };

  /* Envoi d'un formulaire Netlify sans quitter la page */
  function bindForm(form, onOk, prepare) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("button[type=submit]", form), msg = $(".status-line", form), label = btn.textContent;
      if (prepare) prepare();
      btn.disabled = true; btn.textContent = "Envoi…"; msg.hidden = true;
      fetch(location.pathname, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(new FormData(form)).toString() })
        .then(function (r) { if (!r.ok) throw new Error(r.status); onOk(); })
        .catch(function () {
          btn.disabled = false; btn.textContent = label; msg.hidden = false;
          msg.textContent = "L'envoi n'a pas fonctionné et rien n'a été transmis. Réessayez, ou appelez-nous au " + CFG.phone + ".";
        });
    });
  }
  pages.checkout = function () {
    var form = $("#reserve-form"), sum = $("#reserve-sum"), no = "FADE-" + Date.now().toString(36).toUpperCase(), done = false;
    function draw() {
      if (done) return;
      if (!cart.length) { $("#reserve").innerHTML = '<div class="empty"><h1>Votre panier est vide</h1><a class="btn" href="boutique.html">Voir la boutique</a></div>'; return; }
      sum.innerHTML = cart.map(function (l) { var p = byId(l.id); return "<div><span>" + l.qty + " × " + esc(p.name) + "</span><b>" + money(p.price * l.qty) + "</b></div>"; }).join("") + '<div class="grand"><span>À payer au salon</span><b>' + money(subtotal()) + "</b></div>";
    }
    document.addEventListener("cart", draw); draw();
    if (!cart.length) return;
    bindForm(form, function () {
      track("commande-envoyee", { canal: "reservation", montant: subtotal() });
      done = true;
      $("#reserve").innerHTML = '<div class="confirm"><h1>Réservation envoyée</h1><p class="lead">Référence <b>' + no + "</b>. Nous vous contactons pour fixer le créneau. Vous payez sur place.</p><p>" + esc(CFG.salon.name) + "<br>" + CFG.salon.street + ", " + CFG.salon.city + '</p><a class="btn" href="' + CFG.salon.maps + '" target="_blank" rel="noopener">Itinéraire</a></div>';
      cart = []; saveCart(); scrollTo(0, 0);
    }, function () {
      form.elements.reference.value = no;
      form.elements.articles.value = cart.map(function (l) { return l.qty + " x " + byId(l.id).name; }).join(", ");
      form.elements.total.value = money(subtotal());
    });
  };
  pages.withdraw = function () {
    var f = $("#withdraw-form"), ok = $("#withdraw-ok");
    bindForm(f, function () { f.hidden = true; ok.hidden = false; scrollTo(0, 0); });
  };
  pages.thanks = function () {
    var root = $("#thanks-root"), id = (location.search.match(/[?&]session_id=([^&]+)/) || [])[1];
    function fail(msg) { root.innerHTML = "<h1>Commande introuvable</h1><p class=\"lead\">" + esc(msg) + '</p><a class="btn" href="contact.html">Nous contacter</a>'; }
    if (!id) return fail("Si vous venez de payer, votre reçu arrive par e-mail.");
    fetch("/api/order?session_id=" + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (o) {
      if (o.error) return fail(o.error);
      if (o.paid) {
        cart = []; saveCart();
        var seen = store("fade_tracked_orders") || [];
        if (seen.indexOf(o.order) === -1) {
          track("achat", { revenue: o.total, currency: "EUR", commande: o.order, articles: o.items.reduce(function (s, it) { return s + it.qty; }, 0), livraison: o.delivery });
          seen.push(o.order); store("fade_tracked_orders", seen.slice(-20));
        }
      }
      root.innerHTML = "<h1>" + (o.paid ? "Merci" + (o.name ? " " + esc(o.name.split(" ")[0]) : "") + ", c'est payé." : "Paiement en cours de traitement") + "</h1>" +
        '<p class="lead">Commande <b>' + esc(o.order || "") + "</b>. " + (o.paid ? (o.delivery === "retrait" ? "Nous vous contactons pour fixer le créneau de retrait au salon." : "Votre colis part sous 48 h ouvrées.") : "Nous vous confirmons dès réception du paiement.") + "</p>" +
        '<div class="totals">' + o.items.map(function (it) { return "<div><span>" + it.qty + " × " + esc(it.name) + "</span><b>" + money(it.total) + "</b></div>"; }).join("") + "<div><span>Livraison</span><b>" + (o.shipping ? money(o.shipping) : "Offerte") + '</b></div><div class="grand"><span>Total</span><b>' + money(o.total) + "</b></div></div>" +
        '<a class="btn" href="https://instagram.com/' + CFG.instagram + '" target="_blank" rel="noopener">Suivre le salon sur Instagram</a>';
    }).catch(function () { fail("Connexion impossible. Votre paiement reste valable : vérifiez votre e-mail."); });
  };

  /* ---------- démarrage ---------- */
  loadStats(); bindChrome(); renderCart(); bindClips(); bindCompare();
  var page = document.body.dataset.page;
  if (pages[page]) pages[page]();
  if (/[?&]annule=1/.test(location.search) && cart.length) openCart();
  addEventListener("pageshow", function (e) { if (e.persisted) { cart = (store(CART_KEY) || []).filter(function (l) { return byId(l.id); }); renderCart(); } });
})();
