/* FADE — page privée « Commandes » (fade-barbers.fr/commandes), pensée pour le téléphone.
 * Onglets : À traiter · Retraits · Livrées · Stats. Boutons : imprimer l'étiquette, copier l'adresse, fiche colis, marquer envoyé / récupéré. */
(function () {
  "use strict";
  var FROM = "FADE Barbers – Je suis passé chez Souf\n1 allée François Truffaut, 74100 Annemasse";
  var PAYS = { FR: "", MC: "MONACO", BE: "BELGIQUE", LU: "LUXEMBOURG", CH: "SUISSE", DE: "ALLEMAGNE", ES: "ESPAGNE", IT: "ITALIE", NL: "PAYS-BAS", PT: "PORTUGAL", AT: "AUTRICHE", GB: "ROYAUME-UNI", IE: "IRLANDE", PL: "POLOGNE" };
  var MODES = { livraison: "Mondial Relay – domicile", europe: "Europe – domicile", retrait: "Retrait au salon", relais: "Mondial Relay – point relais" };
  // Où créer l'étiquette (en attendant la création directe par le site).
  var LABEL = { relais: ["Mondial Relay", "https://www.mondialrelay.fr/envoi-de-colis/"], livraison: ["Mondial Relay", "https://www.mondialrelay.fr/envoi-de-colis/"], europe: ["La Poste", "https://www.laposte.fr/colissimo-en-ligne"] };
  var app = document.getElementById("app");
  var printBox = document.getElementById("print");
  var toastEl = document.getElementById("toast");
  var orders = [], tab = sessionStorage.getItem("fade_tab") || "envoi", openShip = null, busy = false, error = "", kv = true, sc = false, pick = {}, essai = null, demo = null; /* demo = commande d'exemple (pour apprendre, rien n'est payé ni envoyé) */ /* essai = étiquette d'essai : { enCours, res, erreur, annule } */ /* pick[id] = { points, choix, prix, chargement, erreur } */

  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(n) { return n.toFixed(2).replace(".", ",") + " €"; }
  function when(ts) {
    var d = new Date(ts * 1000), now = new Date();
    var day = d.toDateString() === now.toDateString() ? "aujourd’hui" : d.toDateString() === new Date(now - 864e5).toDateString() ? "hier" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    return day + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  function toast(t) { toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove("on"); }, 2200); }
  function addrText(o) {
    var a = o.adresse; if (!a) return "";
    return [o.nom.toUpperCase(), a.l1, a.l2, (a.cp + " " + a.ville).trim().toUpperCase(), PAYS[a.pays] !== undefined ? PAYS[a.pays] : a.pays].filter(Boolean).join("\n");
  }
  function groups() {
    var g = { envoi: [], retrait: [], fait: [] };
    orders.forEach(function (o) {
      if (o.etat === "envoye" || o.etat === "retire" || o.etat === "livre") g.fait.push(o);
      else if (o.mode === "retrait") g.retrait.push(o);
      else g.envoi.push(o);
    });
    g.envoi.sort(function (a, b) { return a.date - b.date; }); // la plus ancienne d'abord : à envoyer en premier
    g.retrait.sort(function (a, b) { return a.date - b.date; });
    g.fait.sort(function (a, b) { return (b.le || b.date) - (a.le || a.date); });
    return g;
  }

  function api(path, body) {
    return fetch("/api/admin/" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" } : { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return r.ok ? {} : { error: "Réponse inattendue du serveur (code " + r.status + ")" }; }).then(function (j) { j._status = r.status; return j; }); });
  }

  // Commande d'exemple : fausse commande affichée seulement sur ce téléphone, pour apprendre les boutons.
  // L'étiquette passe par le transporteur de test de Sendcloud (gratuite) ; rien n'est enregistré ni envoyé au client.
  function addDemo() {
    demo = { id: "exemple", demo: true, no: "EXEMPLE", date: Math.floor(Date.now() / 1000), nom: "Client Exemple", email: "", tel: "06 00 00 00 00", mode: "livraison",
      adresse: { l1: "1 allée François Truffaut", l2: "", cp: "74100", ville: "Annemasse", pays: "FR" }, relais: "",
      articles: [{ nom: "Kit Airbrush", qte: 1 }, { nom: "Coloration Noir 60 ml", qte: 1 }], total: 121.98, port: 0, etat: "a_faire", suivi: "", le: 0, mail: false, parcel: "", tlink: "", transporteur: "" };
    orders.push(demo); tab = "envoi"; sessionStorage.setItem("fade_tab", tab); render();
    var c = document.getElementById("c-exemple"); if (c) c.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function removeDemo() {
    if (demo && demo.parcel) api("essai", { annuler: demo.parcel }).catch(function () {});
    orders = orders.filter(function (o) { return !o.demo; }); demo = null; delete pick.exemple; render();
  }

  function load(quiet) {
    if (!quiet) { busy = true; render(); }
    return api("orders").then(function (j) {
      busy = false;
      if (j._status === 401) return loginView();
      if (j.error) { error = j.error; } else { error = ""; orders = (j.orders || []).concat(demo ? [demo] : []); kv = j.kv !== false; sc = !!j.sendcloud; }
      render();
    }).catch(function () { busy = false; error = "Pas de connexion internet ?"; render(); });
  }

  function loginView(msg) {
    app.innerHTML = '<form class="login" id="login"><h1>Commandes</h1><p>Entrez le code d’accès FADE.</p>' +
      (msg ? '<p class="msg err">' + esc(msg) + "</p>" : "") +
      '<input id="code" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" placeholder="Code" aria-label="Code d’accès" required>' +
      '<button class="btn btn--dark" type="submit">Entrer</button></form>';
    var f = document.getElementById("login");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var b = f.querySelector("button"); b.disabled = true; b.textContent = "Vérification…";
      api("login", { code: document.getElementById("code").value }).then(function (j) {
        if (j.ok) load(); else loginView(j.error || "Code incorrect");
      }).catch(function () { loginView("Pas de connexion internet ?"); });
    });
    document.getElementById("code").focus();
  }

  function itemsHtml(o) {
    return '<ul class="items">' + o.articles.map(function (l) { return '<li><span class="q">' + l.qte + " ×</span><span>" + esc(l.nom) + "</span></li>"; }).join("") + "</ul>";
  }

  function card(o) {
    var eu = o.mode === "europe";
    var h = '<article class="card' + (o.demo ? " card--demo" : "") + '" id="c-' + esc(o.id) + '">' + (o.demo ? '<p class="demo-t">Commande d’exemple : rien n’est payé, rien n’est envoyé. Essayez les boutons.</p>' : "") + '<div class="card-head"><p class="who">' + esc(o.nom || "Client") + '</p><span class="meta">' + when(o.date) + "</span></div>" +
      '<span class="badge' + (eu ? " eu" : "") + '">' + esc(MODES[o.mode] || o.mode) + "</span> " +
      '<span class="meta">' + esc(o.no) + " · " + money(o.total) + "</span>" + itemsHtml(o);
    if (o.relais) h += '<p class="relay"><b>Point relais choisi :</b> ' + esc(o.relais) + "</p>";
    else if (o.mode === "relais" && o.etat === "a_faire") h += '<p class="relay">Point relais : pas précisé, prendre le plus proche de l’adresse.</p>';
    if (o.adresse && o.etat === "a_faire") h += '<div class="addr">' + esc(addrText(o)) + "</div>";
    h += '<div class="contact">' + (o.tel ? '<a href="tel:' + esc(o.tel.replace(/\s/g, "")) + '">' + esc(o.tel) + "</a>" : "") + (o.email ? '<a href="mailto:' + esc(o.email) + '">' + esc(o.email) + "</a>" : "") + "</div>";

    if (o.etat === "envoye" || o.etat === "retire" || o.etat === "livre") {
      h += '<p class="done-info">' + (o.etat === "livre" ? "Livré ✓" : o.etat === "envoye" ? "En route · colis déposé" : "Récupéré au salon") + (o.le ? " " + when(o.le) : "") + (o.suivi ? " · suivi " + esc(o.suivi) : "") + (o.mail ? " · client prévenu" : "") + "</p>" + (o.tlink ? '<p class="meta"><a href="' + esc(o.tlink) + '" target="_blank" rel="noopener">Voir le suivi du colis</a></p>' : "") +
        '<div class="actions"><button class="btn btn--ghost btn--full" data-act="undo" data-id="' + esc(o.id) + '">Remettre ' + (o.mode === "retrait" ? "dans les retraits" : "à envoyer") + "</button></div>";
    } else if (o.mode === "retrait") {
      h += '<div class="actions">' + (o.tel ? '<a class="btn" style="text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center" href="tel:' + esc(o.tel.replace(/\s/g, "")) + '">Appeler</a>' : '<span></span>') +
        '<button class="btn btn--dark" data-act="retire" data-id="' + esc(o.id) + '">Récupéré ✓</button></div>';
    } else {
      if (sc && o.parcel) {
        h += '<p class="ready">Étiquette prête' + (o.transporteur ? " · " + esc(o.transporteur) : "") + (o.suivi ? " · suivi " + esc(o.suivi) : "") + "</p>" +
          '<div class="actions"><a class="btn btn--dark btn--full btn--link" href="/api/admin/pdf?parcel=' + encodeURIComponent(o.parcel) + '" target="_blank" rel="noopener">Imprimer l’étiquette (PDF)</a>' +
          '<button class="btn" data-act="print" data-id="' + esc(o.id) + '">Fiche colis</button><button class="btn btn--ok" data-act="shipnow" data-id="' + esc(o.id) + '">Colis déposé ✓</button></div>' +
          '<p class="hint">« Colis déposé » envoie tout seul au client l’e-mail avec le numéro de suivi.</p>';
        return h + "</article>";
      }
      var pk = pick[o.id];
      if (sc && pk) {
        h += '<div class="pick"><p class="pick-t">' + (o.mode === "relais" ? "Point relais où livrer :" : "Créer l’étiquette " + (pk.transporteur ? esc(pk.transporteur) : "Mondial Relay") + " (domicile) ?") + "</p>";
        if (pk.chargement) h += '<p class="meta">Recherche…</p>';
        if (pk.erreur) h += '<p class="msg err">' + esc(pk.erreur) + "</p>";
        (pk.points || []).forEach(function (p) {
          h += '<label class="pt"><input type="radio" name="pt-' + esc(o.id) + '" value="' + esc(p.id) + '"' + (pk.choix === p.id ? " checked" : "") + ' data-act="choose" data-id="' + esc(o.id) + '"><span><b>' + esc(p.nom) + "</b><br>" + esc(p.adresse) + (p.km != null ? " · " + String(p.km).replace(".", ",") + " km" : "") + (p.type === "locker" ? " · casier" : "") + "</span></label>";
        });
        if (!o.tel && !o.demo && !pk.chargement) {
          h += '<p class="hint"><b>Ce client n’a pas donné son téléphone</b> (Mondial Relay l’exige). Demandez-le-lui' + (o.email ? ' : <a href="mailto:' + esc(o.email) + '?subject=' + encodeURIComponent("Votre commande FADE " + o.no) + '&body=' + encodeURIComponent("Bonjour, pour expédier votre commande " + o.no + ", Mondial Relay a besoin de votre numéro de téléphone portable. Pouvez-vous me le donner en réponse à ce message ? Merci, FADE Barbers") + '">lui écrire</a>' : "") + ', puis saisissez-le :</p>' +
            '<input class="tel-in" type="tel" inputmode="tel" autocomplete="off" placeholder="06 12 34 56 78" value="' + esc(pk.tel || "") + '" data-act="tel" data-id="' + esc(o.id) + '" style="width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;margin:6px 0">';
        }
        if (!pk.chargement && (o.mode !== "relais" || pk.choix)) h += o.demo ? '<p class="hint">Exemple : étiquette d’essai gratuite (transporteur de test). En vrai, l’étiquette Mondial Relay est payée sur le compte Sendcloud.</p>' : '<p class="hint">L’étiquette est payée sur le compte Sendcloud' + (pk.prix ? " (environ " + money(pk.prix) + ")" : "") + ".</p>";
        h += '<div class="actions"><button class="btn" data-act="pickcancel" data-id="' + esc(o.id) + '">Annuler</button><button class="btn btn--dark" data-act="create" data-id="' + esc(o.id) + '"' + (pk.chargement || (o.mode === "relais" && !pk.choix) ? " disabled" : "") + ">Créer l’étiquette</button></div></div>";
        return h + "</article>";
      }
      h += '<div class="actions"><button class="btn btn--dark btn--full" data-act="label" data-id="' + esc(o.id) + '">Imprimer l’étiquette</button>' +
        '<button class="btn" data-act="copy" data-id="' + esc(o.id) + '">Copier l’adresse</button><button class="btn" data-act="print" data-id="' + esc(o.id) + '">Fiche colis</button>' +
        '<button class="btn btn--ok btn--full" data-act="ship" data-id="' + esc(o.id) + '">Colis déposé ✓</button></div>';
      if (openShip === o.id) {
        h += '<form class="ship-form" data-id="' + esc(o.id) + '"><label for="suivi-' + esc(o.id) + '">Numéro de suivi (sur l’étiquette ou le reçu)</label>' +
          '<input type="text" id="suivi-' + esc(o.id) + '" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' + (o.mode === "relais" ? "ex. 12345678" : "ex. 6A12345678901") + '">' +
          '<p class="hint">Facultatif. Avec le numéro, le client reçoit un e-mail « Votre commande est partie » avec le lien de suivi.</p>' +
          '<label class="check"><input type="checkbox" name="prevenir" checked> Prévenir le client par e-mail</label>' +
          '<div class="actions"><button type="button" class="btn" data-act="cancel">Annuler</button><button type="submit" class="btn btn--dark">Confirmer</button></div></form>';
      }
    }
    return h + "</article>";
  }

  function stats(g) {
    var real = function (o) { return !o.demo; };
    var orders = realOrders(); g = { envoi: g.envoi.filter(real), retrait: g.retrait.filter(real), fait: g.fait.filter(real) };
    var now = new Date(), month0 = new Date(now.getFullYear(), now.getMonth(), 1) / 1000, d30 = now / 1000 - 30 * 864e2;
    var sum = function (l) { return l.reduce(function (s, o) { return s + o.total; }, 0); };
    var mo = orders.filter(function (o) { return o.date >= month0; }), l30 = orders.filter(function (o) { return o.date >= d30; });
    var tile = function (label, val, sub) { return '<div class="tile"><span>' + label + "</span><strong>" + val + "</strong>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>"; };
    var n = function (k) { return k + (k > 1 ? " commandes" : " commande"); };
    var h = '<div class="tiles">' + tile("Ce mois-ci", money(sum(mo)), n(mo.length)) + tile("30 derniers jours", money(sum(l30)), n(l30.length)) +
      tile("Sur 12 mois", money(sum(orders)), n(orders.length)) + tile("Panier moyen", orders.length ? money(sum(orders) / orders.length) : "–", "port compris") + "</div>";
    var done = g.fait.filter(function (o) { return o.le; }), delay = done.length ? done.reduce(function (s, o) { return s + (o.le - o.date); }, 0) / done.length / 3600 : 0;
    h += '<div class="tiles">' + tile("À traiter", g.envoi.length + g.retrait.length, g.retrait.length ? g.retrait.length + " retrait(s) au salon" : "") +
      tile("Livrées", g.fait.length, done.length ? "en " + (delay < 48 ? Math.round(delay) + " h" : Math.round(delay / 24) + " j") + " en moyenne" : "") + "</div>";
    var weeks = [], w0 = new Date(now); w0.setHours(0, 0, 0, 0); w0.setDate(w0.getDate() - ((w0.getDay() + 6) % 7));
    for (var i = 7; i >= 0; i--) { (function (a) { weeks.push({ a: a, v: sum(orders.filter(function (o) { return o.date >= a && o.date < a + 7 * 864e2; })) }); })(w0 / 1000 - i * 7 * 864e2); }
    var max = Math.max.apply(null, weeks.map(function (w) { return w.v; })) || 1;
    h += '<section class="panel"><h2>Ventes par semaine</h2><div class="weeks">' + weeks.map(function (w, i) {
      return '<div class="wk"><span class="v">' + (w.v ? Math.round(w.v) + " €" : "") + '</span><i style="height:' + Math.max(2, Math.round(w.v / max * 100)) + '%"></i><span class="d">' + (i === 7 ? "cette sem." : new Date(w.a * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" })) + "</span></div>";
    }).join("") + "</div></section>";
    var prods = {};
    orders.forEach(function (o) { o.articles.forEach(function (l) { prods[l.nom] = (prods[l.nom] || 0) + l.qte; }); });
    var pl = Object.keys(prods).sort(function (a, b) { return prods[b] - prods[a]; }), pmax = pl.length ? prods[pl[0]] : 1;
    h += '<section class="panel"><h2>Produits vendus</h2>' + (pl.length ? pl.map(function (k) { return '<div class="row"><span>' + esc(k) + "</span><b>" + prods[k] + '</b><i style="width:' + Math.round(prods[k] / pmax * 100) + '%"></i></div>'; }).join("") : '<p class="meta">Aucune vente pour l’instant.</p>') + "</section>";
    var modes = {}; orders.forEach(function (o) { modes[o.mode] = (modes[o.mode] || 0) + 1; });
    var port = orders.reduce(function (s, o) { return s + o.port; }, 0);
    h += '<section class="panel"><h2>Livraison</h2>' + Object.keys(modes).map(function (k) { return '<div class="row"><span>' + esc(MODES[k] || k) + "</span><b>" + modes[k] + "</b></div>"; }).join("") +
      '<div class="row"><span>Frais de port payés par les clients</span><b>' + money(port) + "</b></div></section>";
    return h + '<p class="hint">Montants payés par les clients, port compris, avant frais Stripe.</p>' + essaiPanel();
  }

  // Étiquette d'essai : vérifie Sendcloud de bout en bout avec le transporteur de test (gratuit).
  function essaiPanel() {
    if (!sc) return "";
    var e = essai || {}, r = e.res, h = '<section class="panel"><h2>Tester les étiquettes</h2>';
    if (!r) h += '<p class="meta">Crée une fausse étiquette avec le transporteur de test de Sendcloud : gratuite, jamais envoyée à Mondial Relay. Elle suit exactement le même chemin qu’une vraie.</p>';
    if (r) {
      h += r.etapes.map(function (x) { return '<div class="row"><span>' + (x.ok ? "✓ " : "✗ ") + esc(x.etape) + "</span><b>" + esc(x.detail) + "</b></div>"; }).join("");
      h += '<p class="msg' + (r.ok ? "" : " err") + '">' + (r.ok ? "Tout marche : les vraies étiquettes passeront par le même chemin." : "Un point ne va pas : envoie une capture de cet écran.") + "</p>";
      h += '<div class="actions"><a class="btn btn--dark btn--full btn--link" href="/api/admin/pdf?parcel=' + encodeURIComponent(r.parcel) + '" target="_blank" rel="noopener">Voir l’étiquette d’essai (PDF)</a>' +
        (e.annule ? '<p class="meta btn--full">' + esc(e.annule) + "</p>" : '<button class="btn btn--full" data-act="essai-annuler">Supprimer l’étiquette d’essai</button>') + "</div>";
    }
    if (e.erreur) h += '<p class="msg err">' + esc(e.erreur) + "</p>";
    if (!r) h += '<div class="actions"><button class="btn btn--dark btn--full" data-act="essai"' + (e.enCours ? " disabled" : "") + ">" + (e.enCours ? "Test en cours…" : "Créer une étiquette d’essai (gratuite)") + "</button></div>";
    return h + "</section>";
  }

  function render() {
    var g = groups();
    var tabs = [["envoi", "À traiter"], ["retrait", "Retraits"], ["fait", "Livrées"], ["stats", "Stats"]];
    var h = '<header class="top"><div class="top-row"><h1>Commandes FADE</h1><button class="refresh" data-act="refresh">' + (busy ? "Mise à jour…" : "Actualiser") + "</button></div>" +
      '<div class="tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" aria-selected="' + (tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + (g[t[0]] ? "<b>" + g[t[0]].length + "</b>" : "") + "</button>"; }).join("") + "</div></header><main>";
    if (error) h += '<p class="msg err">' + esc(error) + "</p>";
    if (!kv) h += '<p class="msg err">Le stockage des états n’est pas branché : les boutons « Envoyé » ne marcheront pas.</p>';
    if (tab === "stats") { app.innerHTML = h + stats(g) + "</main>"; return; }
    var list = g[tab];
    if (tab === "envoi") h += demo ? '<div class="bar"><button class="btn btn--ghost" style="flex:1" data-act="demo-off">Retirer la commande d’exemple</button></div>'
      : '<div class="bar"><button class="btn btn--ghost" style="flex:1" data-act="demo-on">Voir une commande d’exemple (pour apprendre)</button></div>';
    if (tab === "envoi" && list.length > 1) h += '<div class="bar"><button class="btn btn--full" style="flex:1" data-act="printall">Imprimer les ' + list.length + " fiches colis</button></div>";
    if (!list.length) h += '<p class="empty">' + (busy ? "Chargement…" : tab === "envoi" ? "Tout est traité. Rien à envoyer." : tab === "retrait" ? "Aucun retrait en attente." : "Rien pour l’instant.") + "</p>";
    else h += list.slice(0, tab === "fait" ? 60 : 500).map(card).join("");
    app.innerHTML = h + "</main>";
    if (openShip) { var i = document.getElementById("suivi-" + openShip); if (i) i.focus(); }
  }

  function sheet(o) {
    return '<section class="sheet"><div class="cut"><small>À coller sur le colis · ' + esc(o.no) + "</small>" +
      '<div class="to">' + esc(addrText(o)) + "</div>" + (o.tel ? '<div class="to-tel">Tél. ' + esc(o.tel) + "</div>" : "") +
      '<div class="from">Expéditeur : ' + esc(FROM).replace(/\n/g, ", ") + "</div></div>" +
      '<div class="pack"><h2>Dans le colis</h2><ul>' + o.articles.map(function (l) { return "<li>" + l.qte + " × " + esc(l.nom) + "</li>"; }).join("") + "</ul>" +
      "<p>Commande " + esc(o.no) + " du " + new Date(o.date * 1000).toLocaleDateString("fr-FR") + " · " + esc(MODES[o.mode] || o.mode) + " · " + esc(o.email) + "</p></div></section>";
  }
  function printOrders(list) {
    printBox.innerHTML = list.map(sheet).join("");
    setTimeout(function () { window.print(); }, 50);
  }

  function realOrders() { return orders.filter(function (o) { return !o.demo; }); }
  function find(id) { return orders.filter(function (o) { return o.id === id; })[0]; }
  function setState(id, etat, extra) {
    var d = find(id);
    if (d && d.demo) {
      d.etat = etat; d.le = etat === "a_faire" ? 0 : Math.floor(Date.now() / 1000);
      if (etat === "envoye" && extra && extra.suivi) d.suivi = extra.suivi;
      if (etat === "envoye" && d.parcel) { api("essai", { annuler: d.parcel }).catch(function () {}); d.parcel = ""; } // l'étiquette d'essai ne sert plus
      openShip = null; render();
      toast(etat === "envoye" ? "Exemple : en vrai, le client reçoit l’e-mail de suivi" : "Exemple remis à envoyer");
      return Promise.resolve();
    }
    var b = { id: id, etat: etat };
    for (var k in extra || {}) b[k] = extra[k];
    return api("mark", b).then(function (j) {
      if (j._status === 401) return loginView("Reconnectez-vous.");
      if (!j.ok) { toast(j.error || "Erreur, réessayez"); return; }
      var o = find(id); if (o) { o.etat = j.etat; o.suivi = j.suivi; o.le = j.le; o.mail = j.mail; }
      if (j.etat === "a_faire" && o && !o.parcel) o.suivi = "";
      openShip = null; render();
      toast(etat === "envoye" ? (j.mailed ? "Déposé · client prévenu par e-mail" : "Marqué comme déposé") : etat === "retire" ? "Marqué récupéré" : "Remis en attente");
    }).catch(function () { toast("Pas de connexion internet ?"); });
  }

  app.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab],[data-act]"); if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; sessionStorage.setItem("fade_tab", tab); openShip = null; render(); window.scrollTo(0, 0); return; }
    var o = find(t.dataset.id), act = t.dataset.act;
    if (act === "refresh") return load();
    if (act === "demo-on") return addDemo();
    if (act === "demo-off") return removeDemo();
    if (act === "printall") return printOrders(groups().envoi);
    if (act === "cancel") { openShip = null; return render(); }
    if (act === "essai") {
      essai = { enCours: true }; render();
      return api("essai", {}).then(function (j) {
        if (j._status === 401) return loginView("Reconnectez-vous.");
        essai = j.error ? { erreur: j.error } : { res: j }; render();
      }).catch(function () { essai = { erreur: "Pas de connexion internet ?" }; render(); });
    }
    if (act === "essai-annuler" && essai && essai.res) {
      t.disabled = true; t.textContent = "Suppression…";
      return api("essai", { annuler: essai.res.parcel }).then(function (j) {
        if (j._status === 401) return loginView("Reconnectez-vous.");
        if (j.error) essai.erreur = j.error; else essai.annule = "Étiquette d’essai supprimée chez Sendcloud.";
        render();
      }).catch(function () { essai.erreur = "Pas de connexion internet ?"; render(); });
    }
    if (!o) return;
    if (act === "copy") {
      var txt = addrText(o) + (o.tel ? "\nTél. " + o.tel : "");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast("Adresse copiée"); }, function () { window.prompt("Copiez l’adresse :", txt); });
    } else if (act === "print") printOrders([o]);
    else if (act === "label" && sc) {
      pick[o.id] = { chargement: true }; render();
      if (o.mode === "relais") {
        api("points?id=" + encodeURIComponent(o.id)).then(function (j) {
          if (j._status === 401) return loginView("Reconnectez-vous.");
          pick[o.id] = j.error ? { erreur: j.error } : { points: j.points || [], prix: j.prix, choix: "" };
          if (!j.error && !(j.points || []).length) pick[o.id].erreur = "Aucun point relais trouvé près de cette adresse.";
          render();
        }).catch(function () { pick[o.id] = { erreur: "Pas de connexion internet ?" }; render(); });
      } else if (o.demo) { pick[o.id] = {}; render(); }
      else {
        api("points?domicile=1&id=" + encodeURIComponent(o.id)).then(function (j) {
          if (j._status === 401) return loginView("Reconnectez-vous.");
          pick[o.id] = j.error ? { erreur: j.error } : { prix: j.prix, transporteur: j.transporteur };
          render();
        }).catch(function () { pick[o.id] = { erreur: "Pas de connexion internet ?" }; render(); });
      }
    }
    else if (act === "choose") { if (pick[o.id]) { pick[o.id].choix = t.value; render(); } }
    else if (act === "pickcancel") { delete pick[o.id]; render(); }
    else if (act === "create" && o.demo) {
      var pkd = pick[o.id] || {}; t.disabled = true; t.textContent = "Création…";
      api("essai", {}).then(function (j) {
        if (j._status === 401) return loginView("Reconnectez-vous.");
        if (j.error || !j.parcel) { pkd.erreur = j.error || "Erreur, réessayez"; render(); return; }
        delete pick[o.id]; o.parcel = j.parcel; o.suivi = j.suivi || ""; o.transporteur = "transporteur de test (exemple)";
        render(); toast("Étiquette d’exemple créée : appuyez sur « Imprimer l’étiquette »");
      }).catch(function () { pkd.erreur = "Pas de connexion internet ?"; render(); });
    }
    else if (act === "create") {
      var pk2 = pick[o.id] || {};
      if (!o.tel && !String(pk2.tel || "").trim()) { pk2.erreur = "Saisissez d’abord le téléphone du client."; render(); return; }
      t.disabled = true; t.textContent = "Création…";
      api("label", { id: o.id, point: pk2.choix || "", tel: pk2.tel || "" }).then(function (j) {
        if (j._status === 401) return loginView("Reconnectez-vous.");
        if (!j.ok) { pk2.erreur = j.error || "Erreur, réessayez"; render(); return; }
        if (pk2.tel && !o.tel) o.tel = pk2.tel;
        delete pick[o.id]; o.parcel = j.parcel; o.suivi = j.suivi || o.suivi; o.tlink = j.tlink || ""; o.transporteur = j.transporteur || "";
        render(); toast("Étiquette créée : appuyez sur « Imprimer l’étiquette »");
      }).catch(function () { pk2.erreur = "Pas de connexion internet ?"; render(); });
    }
    else if (act === "shipnow") { t.disabled = true; setState(o.id, "envoye", { suivi: o.suivi || "", prevenir: true }); }
    else if (act === "label") {
      var l = LABEL[o.mode] || LABEL.livraison, txt2 = addrText(o) + (o.tel ? "\nTél. " + o.tel : "");
      var go = function () { toast("Adresse copiée : collez-la sur " + l[0]); setTimeout(function () { window.open(l[1], "_blank", "noopener"); }, 600); };
      (navigator.clipboard ? navigator.clipboard.writeText(txt2) : Promise.reject()).then(go, function () { window.prompt("Copiez l’adresse puis ouvrez " + l[0] + " :", txt2); window.open(l[1], "_blank", "noopener"); });
    }
    else if (act === "ship") { openShip = openShip === o.id ? null : o.id; render(); }
    else if (act === "retire") { t.disabled = true; setState(o.id, "retire"); }
    else if (act === "undo") { t.disabled = true; setState(o.id, "a_faire"); }
  });
  app.addEventListener("input", function (e) {
    var t = e.target; if (!t || t.dataset.act !== "tel") return;
    if (pick[t.dataset.id]) { pick[t.dataset.id].tel = t.value; pick[t.dataset.id].erreur = ""; }
  });
  app.addEventListener("submit", function (e) {
    var f = e.target.closest(".ship-form"); if (!f) return;
    e.preventDefault();
    var btn = f.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "Envoi…";
    setState(f.dataset.id, "envoye", { suivi: f.querySelector('input[type="text"]').value, prevenir: f.querySelector('[name="prevenir"]').checked })
      .then(function () { btn.disabled = false; btn.textContent = "Confirmer"; });
  });
  // Mise à jour toute seule quand on revient sur la page, et toutes les 2 minutes.
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !openShip) load(true); });
  setInterval(function () { if (!document.hidden && !openShip) load(true); }, 120000);
  load();
})();
