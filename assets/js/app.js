/* FADE — boutique (aucune dépendance). */
(function () {
  "use strict";
  var CFG = window.FADE_CONFIG, PRODUCTS = window.FADE_PRODUCTS, R = window.FADE_R;
  var money = R.money, esc = R.esc;
  var CART_KEY = "fade_cart_v1", SHIP_KEY = "fade_ship_v1", REM_KEY = "fade_relance_v1";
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
  var cart = (store(CART_KEY) || []).filter(function (l) { return l && byId(l.id) && !byId(l.id).soldOut && l.qty > 0; });
  var shipId = store(SHIP_KEY) || "relais";
  /* Rappel par e-mail si le paiement n'est pas fini : seulement si le client coche la case (accord). */
  var remind = store(REM_KEY) || { on: false, mail: "" };
  function remindBox() {
    return '<div class="remind"><label class="remind-check"><input type="checkbox" id="remind-on"' + (remind.on ? " checked" : "") + '><span>M’envoyer un e-mail si je ne termine pas ma commande</span></label>' +
      '<input class="remind-mail" type="email" id="remind-mail" inputmode="email" autocomplete="email" placeholder="Votre e-mail" aria-label="Votre e-mail" value="' + esc(remind.mail || "") + '"' + (remind.on ? "" : " hidden") + "></div>";
  }
  function ship() { return CFG.shipping.filter(function (s) { return s.id === shipId; })[0] || CFG.shipping[0]; }
  function count() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  function subtotal() { return cart.reduce(function (s, l) { return s + byId(l.id).price * l.qty; }, 0); }
  function shipCost(s, sub) { return CFG.shipPrice(s, cart.map(function (l) { return byId(l.id); }), sub); }
  function total() { return subtotal() + shipCost(ship(), subtotal()); }
  /* ---------- navigateur intégré (TikTok, Instagram…) : le panier suit dans le lien ---------- */
  var IN_APP = /musical_ly|BytedanceWebview|TikTok|Instagram|FBAN|FBAV|Snapchat/i.test(navigator.userAgent);
  function cartLink() {
    var u = new URL(location.href);
    if (cart.length) u.searchParams.set("panier", cart.map(function (l) { return l.id + ":" + l.qty; }).join(",")); else u.searchParams.delete("panier");
    u.searchParams.delete("annule");
    return u;
  }
  function syncUrl() { if (IN_APP && document.body.dataset.page !== "thanks") history.replaceState(history.state, "", cartLink()); }
  // Seuls des identifiants du catalogue et des quantités 1..99 sont acceptés ; un panier existant n'est jamais écrasé.
  function cartFromUrl() {
    var raw = new URLSearchParams(location.search).get("panier");
    if (!raw || cart.length) return false;
    raw.split(",").slice(0, 10).forEach(function (x) {
      var a = x.split(":"), p = byId(a[0]), q = Math.min(99, Math.floor(+a[1]));
      if (p && !p.hidden && !p.soldOut && q > 0 && !cart.some(function (l) { return l.id === p.id; })) cart.push({ id: p.id, qty: q });
    });
    if (cart.length) store(CART_KEY, cart);
    return cart.length > 0;
  }
  function inAppHelp() {
    if (!IN_APP) return "";
    var wallet = /iPhone|iPad|iPod/.test(navigator.userAgent) ? ["Apple Pay", "Safari"] : ["Google Pay", "Chrome"];
    return '<div class="inapp"><p><b>' + wallet[0] + ' ?</b> Touchez <b>•••</b> puis <b>Ouvrir dans le navigateur</b> (' + wallet[1] + '). Votre panier suit.</p><button type="button" class="btn btn--sm" data-copy>Copier le lien</button></div>';
  }
  function copyCart(btn) {
    function done(ok) { btn.textContent = ok ? "Lien copié" : "Impossible"; }
    track("copie-lien-panier", {});
    if (navigator.clipboard) navigator.clipboard.writeText(cartLink().href).then(function () { done(true); }, function () { done(false); }); else done(false);
  }
  function saveCart() { store(CART_KEY, cart); syncUrl(); renderCart(); }
  function addToCart(id, qty, silent) {
    qty = Math.max(1, qty || 1);
    var line = cart.filter(function (l) { return l.id === id; })[0], p = byId(id);
    if (!p || p.soldOut) return; // rupture de stock : jamais dans le panier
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
    if (!kit || kit.soldOut || !from) return "";
    var both = has("airbrush") && has("coloration-noir");
    var diff = both ? byId("airbrush").price + byId("coloration-noir").price - kit.price : kit.price - byId(from).price;
    var txt = both ? "Le kit contient les deux : économisez " + money(diff) + "." : from === "airbrush" ? "L'airbrush s'utilise avec la coloration. Prenez le kit : + " + money(diff) + "." : "Avec l'airbrush, c'est plus régulier. Passez au kit : + " + money(diff) + ".";
    return '<div class="upsell"><img src="' + kit.image + '" alt="" width="64" height="64"><p>' + txt + '</p><button type="button" class="btn btn--sm" data-upsell="' + (both ? "both" : from) + '">Prendre le kit</button></div>';
  }
  function meter(sub) {
    if (!ship().free) return "";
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
      body.innerHTML = '<div class="empty"><p>Votre panier est vide.</p><a class="btn" href="boutique">Voir la boutique</a></div>';
    } else {
      var sub = subtotal(), s = ship(), sc = shipCost(s, sub);
      body.innerHTML = meter(sub) + cart.map(function (l) {
        var p = byId(l.id);
        return '<div class="line"><img src="' + p.image + '" alt="" width="80" height="80"><div><div class="line-top"><a href="produit-' + p.id + '">' + esc(p.name) + "</a><b>" + money(p.price * l.qty) + "</b></div>" +
          '<div class="line-act"><div class="qty qty--sm"><button type="button" data-q="-1" data-id="' + p.id + '" aria-label="Diminuer">−</button><output>' + l.qty + '</output><button type="button" data-q="1" data-id="' + p.id + '" aria-label="Augmenter">+</button></div><button type="button" class="remove" data-remove="' + p.id + '">Retirer</button></div></div></div>';
      }).join("") + upsell();
      foot.innerHTML = '<div class="ship-pick" role="radiogroup" aria-label="Mode de réception">' + CFG.shipping.map(function (x) {
        var c = shipCost(x, sub);
        return '<label><input type="radio" name="ship" value="' + x.id + '"' + (x.id === s.id ? " checked" : "") + '><span><b>' + esc(x.label) + "</b><small>" + esc(x.desc) + "</small></span><em>" + (c ? money(c) : x.id === "retrait" ? "Gratuit" : "Offerte") + "</em></label>";
      }).join("") + "</div>" + remindBox() +
        '<p class="status-line err" id="pay-status" role="alert" hidden></p>' +
        inAppHelp() +
        '<button class="btn btn--buy btn--block" type="button" id="pay-btn">Payer ' + money(sub + sc) + "</button>" +
        '<p class="pay-note">Carte, ou Apple Pay et Google Pay selon votre appareil, sur la page sécurisée Stripe. En payant, vous acceptez les <a href="legal#cgv">conditions de vente</a>.</p>' +
        '<p class="pay-note">Une question avant de payer ? <a href="https://instagram.com/' + CFG.instagram + '" target="_blank" rel="noopener">Instagram</a> ou <a href="tel:+33760335510">' + esc(CFG.phone) + "</a></p>" +
        "";
    }
    document.dispatchEvent(new CustomEvent("cart"));
  }
  function pay() {
    var btn = $("#pay-btn"), msg = $("#pay-status"), label = btn.textContent;
    if (remind.on && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(remind.mail || "")) {
      msg.hidden = false; msg.textContent = "Indiquez votre e-mail pour le rappel, ou décochez la case.";
      var m = $("#remind-mail"); if (m) m.focus();
      return;
    }
    btn.disabled = true; btn.textContent = "Ouverture du paiement…"; msg.hidden = true;
    track("validation-commande", { paiement: "carte", livraison: shipId, articles: count(), montant: total() });
    fetch("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ items: cart, shipping: shipId, relance: remind.on && remind.mail ? remind.mail : "" })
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
      var t = e.target.closest("[data-close],[data-add],[data-q],[data-remove],[data-upsell],#pay-btn,[data-track],[data-copy]");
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
      else if ("copy" in d) copyCart(t);
      else if (d.track) track(d.track, { page: location.pathname });
    });
    document.addEventListener("change", function (e) {
      if (e.target.name === "ship") { shipId = e.target.value; store(SHIP_KEY, shipId); renderCart(); var r = $('input[name="ship"]:checked'); if (r) r.focus({ preventScroll: true }); }
      if (e.target.id === "remind-on") {
        remind.on = e.target.checked; store(REM_KEY, remind);
        var m = $("#remind-mail"); if (m) { m.hidden = !remind.on; if (remind.on && !m.value) m.focus(); }
      }
    });
    document.addEventListener("input", function (e) {
      if (e.target.id === "remind-mail") { remind.mail = e.target.value.trim(); store(REM_KEY, remind); }
    });
  }

  /* ---------- vidéos : démarrage automatique, lues quand elles sont visibles ---------- */
  function bindClips() {
    var clips = $$("video[data-clip]"), blocked = false;
    function boxOf(v) { return v.closest(".clip, .film-media, .story-screen"); }
    function start(v) {
      var p = v.play();
      if (p) p.catch(function (e) { if (e && e.name === "NotAllowedError") { blocked = true; if (v._seen) animate(v); } });
    }
    /* Le téléphone refuse la vidéo (économie d'énergie, certaines applications) : une image animée, elle, démarre toujours. */
    function animate(v) {
      var box = boxOf(v);
      if (v.dataset.stop || $(".relais", box)) return;
      var img = new Image();
      img.className = "relais"; img.alt = ""; img.setAttribute("aria-hidden", "true");
      img.width = v.getAttribute("width"); img.height = v.getAttribute("height");
      img.onload = function () { if (img.parentNode) box.classList.add("is-relais"); };
      img.src = $("source", v).getAttribute("src").replace(/\.mp4$/, ".webp");
      box.insertBefore(img, v.nextSibling);
    }
    function still(v) { var box = boxOf(v), img = $(".relais", box); if (img) box.removeChild(img); box.classList.remove("is-relais"); }
    /* Au premier toucher, on débloque toutes les vidéos d'un coup, même celles plus bas dans la page. */
    function unlock(e) {
      if (!blocked) return;
      if (e.type !== "click" && e.target.closest && e.target.closest(".clip-btn")) return;
      clips.forEach(function (v) {
        if (v.dataset.stop || !v.paused) return;
        var p = v.play();
        if (p) p.then(function () { blocked = false; if (!v._seen) v.pause(); }).catch(function () {});
      });
    }
    ["touchend", "click", "keydown"].forEach(function (t) { document.addEventListener(t, unlock, { passive: true }); });
    var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        v._seen = e.isIntersecting && e.intersectionRatio >= .3;
        if (v._seen && !v.dataset.stop) start(v); else if (!v._seen) v.pause();
      });
    }, { threshold: [0, .35] }) : null;
    /* Retour sur l'onglet ou bouton « retour » depuis le paiement : on relance ce qui est à l'écran. */
    function resume() { if (document.visibilityState !== "hidden") clips.forEach(function (v) { if (v._seen && v.paused && !v.dataset.stop) start(v); }); }
    document.addEventListener("visibilitychange", resume); window.addEventListener("pageshow", resume);
    clips.forEach(function (v) {
      var box = boxOf(v), b = $(".clip-btn", box);
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("webkit-playsinline", "");
      function sync() { box.classList.toggle("playing", !v.paused); }
      v.addEventListener("play", sync); v.addEventListener("pause", sync);
      v.addEventListener("playing", function () { still(v); });
      if (b) b.addEventListener("click", function () {
        if (v.paused) { delete v.dataset.stop; start(v); } else { v.dataset.stop = "1"; v.pause(); }
      });
      if (io) io.observe(v); else { v._seen = true; start(v); }
    });
  }

  /* ---------- navigateur de TikTok / Instagram : la lecture normale d'une vidéo s'y ouvre en plein écran.
     On ne lance donc jamais « play » : on fait avancer la vidéo image par image nous-mêmes (elle reste dans la page,
     sans bouton ni pause). Les versions « .k.mp4 » ont une image clé à chaque image pour que ce soit fluide. ---------- */
  function bindManual() {
    var vids = $$("video[data-clip]").filter(function (v) { return !v.closest(".story"); });
    var near = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { var v = e.target; if (v.preload !== "auto") { v.preload = "auto"; v.load(); } near.unobserve(v); } });
    }, { rootMargin: "300px 500px" }) : null;
    var seen = "IntersectionObserver" in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { e.target._seen = e.isIntersecting; }); }, { threshold: .3 }) : null;
    vids.forEach(function (v) {
      var box = v.closest(".clip, .film-media"), s = $("source", v);
      v.removeAttribute("autoplay"); v.pause(); v.muted = true; v.playsInline = true; v.controls = false; v._t = 0; v._busy = false;
      if (s) s.setAttribute("src", s.getAttribute("src").replace(/\.mp4$/, ".k.mp4"));
      v.preload = "none"; v.load();
      v.addEventListener("seeked", function () { v._busy = false; });
      v.style.pointerEvents = "none";
      $$(".clip-btn", box).forEach(function (n) { n.parentNode.removeChild(n); });
      if (box) box.classList.add("playing");
      if (seen) seen.observe(v); else v._seen = true;
      if (near) near.observe(v); else { v.preload = "auto"; v.load(); }
    });
    var last = performance.now();
    function frame(now) {
      var dt = Math.min(.1, (now - last) / 1000); last = now;
      if (document.visibilityState !== "hidden") vids.forEach(function (v) {
        if (!v._seen || v._busy || v.readyState < 2 || !v.duration) return;
        v._t += dt; if (v._t >= v.duration) v._t = 0;
        v._busy = true; v.currentTime = v._t;
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  /* ---------- film d'accueil : étiquette Avant / Après calée sur l'image ---------- */
  function bindPhases() {
    $$("video[data-phases]").forEach(function (v) {
      var list = v.dataset.phases.split(";").map(function (x) { var i = x.indexOf(":"); return [+x.slice(0, i), x.slice(i + 1)]; });
      var tag = $(".phase", v.parentNode), cur = 0;
      function tick() {
        var n = 0; list.forEach(function (p, i) { if (v.currentTime >= p[0]) n = i; });
        if (n !== cur) { cur = n; tag.textContent = list[n][1]; tag.classList.toggle("is-after", /^Après/.test(list[n][1])); }
      }
      function loop() { tick(); if (!v.paused) requestAnimationFrame(loop); }
      v.addEventListener("play", loop); v.addEventListener("timeupdate", tick);
    });
  }
  /* ---------- vidéos à chapitres ---------- */
  function bindStories() {
    $$(".story").forEach(function (st) {
      var v = $("video", st), btns = $$("[data-seek]", st), cur = 0, seen = false, running = false;
      function paint() {
        var t = v.currentTime, end = v.duration || 1;
        btns.forEach(function (b, i) {
          var a = +b.dataset.seek, z = i + 1 < btns.length ? +btns[i + 1].dataset.seek : end;
          $("i", b).style.setProperty("--p", Math.max(0, Math.min(1, (t - a) / (z - a))));
          if (t >= a && t < z && i !== cur) { btns[cur].removeAttribute("aria-current"); b.setAttribute("aria-current", "true"); cur = i; }
        });
      }
      function loop() { paint(); running = !v.paused; if (running) requestAnimationFrame(loop); }
      v.addEventListener("play", function () {
        if (!seen && v._seen) { seen = true; track("video-vue", { video: $("source", v).getAttribute("src") }); }
        if (!running) { running = true; requestAnimationFrame(loop); }
      });
      v.addEventListener("timeupdate", paint); v.addEventListener("seeked", paint);
      btns.forEach(function (b) {
        b.addEventListener("click", function () {
          function go() { v.currentTime = +b.dataset.seek + .05; delete v.dataset.stop; var p = v.play(); if (p) p.catch(function () {}); }
          track("video-chapitre", { chapitre: b.textContent });
          if (v.readyState) go(); else { v.addEventListener("loadedmetadata", go, { once: true }); v.preload = "auto"; v.load(); }
        });
      });
    });
  }
  /* ---------- apparitions au défilement, balayage de l'avant/après ---------- */
  function bindMotion() {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -6% 0px" });
    $$(".rv").forEach(function (el) { if (el.getBoundingClientRect().top < innerHeight) el.classList.add("in"); else io.observe(el); });
    document.documentElement.classList.add("anim");
    $$("[data-sweep]").forEach(function (box) {
      var touched = false;
      ["pointerdown", "input"].forEach(function (n) { box.addEventListener(n, function () { touched = true; }); });
      var o = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        o.disconnect();
        var keys = [50, 90, 10, 50], t0 = null;
        requestAnimationFrame(function step(now) {
          if (touched) return;
          if (t0 === null) t0 = now;
          var k = (now - t0) / 900, i = Math.floor(k);
          if (i >= keys.length - 1) { box.style.setProperty("--x", "50%"); return; }
          var f = k - i; f = f * f * (3 - 2 * f);
          box.style.setProperty("--x", keys[i] + (keys[i + 1] - keys[i]) * f + "%");
          requestAnimationFrame(step);
        });
      }, { threshold: .65 });
      o.observe(box);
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
  pages.home = function () {
    var bar = $("#home-buy"), film = $("#stage") || $(".film"), order = $("#commander");
    // La barre apparaît après les vidéos et s'efface quand les offres sont déjà à l'écran.
    function upd() {
      var r = order.getBoundingClientRect();
      bar.classList.toggle("show", film.getBoundingClientRect().bottom < innerHeight * .4 && (r.top > innerHeight * .7 || r.bottom < innerHeight * .3));
    }
    addEventListener("scroll", upd, { passive: true }); upd();
  };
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

  pages.withdraw = function () {
    var f = $("#withdraw-form"), ok = $("#withdraw-ok");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = function (n) { return f.elements[n].value.trim(); };
      var txt = "Je vous notifie par la présente ma rétractation du contrat de vente portant sur la commande ci-dessous.\n\nNom : " + v("nom") + "\nCommande : " + v("commande") + "\nE-mail : " + v("email") + "\nArticles : " + (v("articles") || "toute la commande") + "\nDate : " + new Date().toLocaleDateString("fr-FR");
      $("#withdraw-text").textContent = txt;
      $("#withdraw-send").href = "mailto:" + CFG.email + "?subject=" + encodeURIComponent("Rétractation commande " + v("commande")) + "&body=" + encodeURIComponent(txt);
      f.hidden = true; ok.hidden = false; scrollTo(0, 0);
    });
    $("#withdraw-send").addEventListener("click", function () { track("retractation", {}); });
    $("#withdraw-edit").addEventListener("click", function () { ok.hidden = true; f.hidden = false; });
  };
  pages.thanks = function () {
    var root = $("#thanks-root"), id = (location.search.match(/[?&]session_id=([^&]+)/) || [])[1];
    function fail(msg) { root.innerHTML = "<h1>Commande introuvable</h1><p class=\"lead\">" + esc(msg) + '</p><a class="btn" href="contact">Nous contacter</a>'; }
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
  var restored = cartFromUrl();
  loadStats(); bindChrome(); syncUrl(); renderCart(); bindPhases(); bindStories(); if (IN_APP) bindManual(); else bindClips(); bindCompare(); bindMotion();
  if (IN_APP) track("navigateur-integre", {});
  var page = document.body.dataset.page;
  if (pages[page]) pages[page]();
  if ((restored || /[?&]annule=1/.test(location.search)) && cart.length) openCart();
  addEventListener("pageshow", function (e) { if (e.persisted) { cart = (store(CART_KEY) || []).filter(function (l) { return byId(l.id) && !byId(l.id).soldOut; }); renderCart(); } });
})();
