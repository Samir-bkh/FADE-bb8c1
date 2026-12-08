/* FADE — page privée « Commandes » (fade-barbers.fr/commandes), pensée pour le téléphone.
 * Onglets : À envoyer · Retraits · Faites. Boutons : copier l'adresse, imprimer, marquer envoyé / récupéré. */
(function () {
  "use strict";
  var FROM = "FADE Barbers – Je suis passé chez Souf\n1 allée François Truffaut, 74100 Annemasse";
  var PAYS = { FR: "", MC: "MONACO", BE: "BELGIQUE", LU: "LUXEMBOURG", CH: "SUISSE", DE: "ALLEMAGNE", ES: "ESPAGNE", IT: "ITALIE", NL: "PAYS-BAS", PT: "PORTUGAL", AT: "AUTRICHE", GB: "ROYAUME-UNI", IE: "IRLANDE", PL: "POLOGNE" };
  var MODES = { livraison: "Colissimo France", europe: "Europe – domicile", retrait: "Retrait au salon", relais: "Point relais (ancien)" };
  var app = document.getElementById("app");
  var printBox = document.getElementById("print");
  var toastEl = document.getElementById("toast");
  var orders = [], tab = sessionStorage.getItem("fade_tab") || "envoi", openShip = null, busy = false, error = "", kv = true;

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
      if (o.etat === "envoye" || o.etat === "retire") g.fait.push(o);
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
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
  }

  function load(quiet) {
    if (!quiet) { busy = true; render(); }
    return api("orders").then(function (j) {
      busy = false;
      if (j._status === 401) return loginView();
      if (j.error) { error = j.error; } else { error = ""; orders = j.orders || []; kv = j.kv !== false; }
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
    var h = '<article class="card" id="c-' + esc(o.id) + '"><div class="card-head"><p class="who">' + esc(o.nom || "Client") + '</p><span class="meta">' + when(o.date) + "</span></div>" +
      '<span class="badge' + (eu ? " eu" : "") + '">' + esc(MODES[o.mode] || o.mode) + "</span> " +
      '<span class="meta">' + esc(o.no) + " · " + money(o.total) + "</span>" + itemsHtml(o);
    if (o.adresse && o.etat === "a_faire") h += '<div class="addr">' + esc(addrText(o)) + "</div>";
    h += '<div class="contact">' + (o.tel ? '<a href="tel:' + esc(o.tel.replace(/\s/g, "")) + '">' + esc(o.tel) + "</a>" : "") + (o.email ? '<a href="mailto:' + esc(o.email) + '">' + esc(o.email) + "</a>" : "") + "</div>";

    if (o.etat === "envoye" || o.etat === "retire") {
      h += '<p class="done-info">' + (o.etat === "envoye" ? "Envoyé" : "Récupéré") + (o.le ? " " + when(o.le) : "") + (o.suivi ? " · suivi " + esc(o.suivi) : "") + (o.mail ? " · client prévenu" : "") + "</p>" +
        '<div class="actions"><button class="btn btn--ghost btn--full" data-act="undo" data-id="' + esc(o.id) + '">Remettre ' + (o.mode === "retrait" ? "dans les retraits" : "à envoyer") + "</button></div>";
    } else if (o.mode === "retrait") {
      h += '<div class="actions">' + (o.tel ? '<a class="btn" style="text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center" href="tel:' + esc(o.tel.replace(/\s/g, "")) + '">Appeler</a>' : '<span></span>') +
        '<button class="btn btn--dark" data-act="retire" data-id="' + esc(o.id) + '">Récupéré ✓</button></div>';
    } else {
      h += '<div class="actions"><button class="btn" data-act="copy" data-id="' + esc(o.id) + '">Copier l’adresse</button><button class="btn" data-act="print" data-id="' + esc(o.id) + '">Imprimer</button>' +
        '<button class="btn btn--dark btn--full" data-act="ship" data-id="' + esc(o.id) + '">Envoyé ✓</button></div>';
      if (openShip === o.id) {
        h += '<form class="ship-form" data-id="' + esc(o.id) + '"><label for="suivi-' + esc(o.id) + '">Numéro de suivi (sur le reçu de la Poste)</label>' +
          '<input type="text" id="suivi-' + esc(o.id) + '" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ex. 6A12345678901">' +
          '<p class="hint">Facultatif. Avec le numéro, le client reçoit un e-mail « Votre commande est partie » avec le lien de suivi.</p>' +
          '<label class="check"><input type="checkbox" name="prevenir" checked> Prévenir le client par e-mail</label>' +
          '<div class="actions"><button type="button" class="btn" data-act="cancel">Annuler</button><button type="submit" class="btn btn--dark">Confirmer</button></div></form>';
      }
    }
    return h + "</article>";
  }

  function render() {
    var g = groups();
    var tabs = [["envoi", "À envoyer"], ["retrait", "Retraits"], ["fait", "Faites"]];
    var h = '<header class="top"><div class="top-row"><h1>Commandes FADE</h1><button class="refresh" data-act="refresh">' + (busy ? "Mise à jour…" : "Actualiser") + "</button></div>" +
      '<div class="tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" aria-selected="' + (tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + "<b>" + g[t[0]].length + "</b></button>"; }).join("") + "</div></header><main>";
    if (error) h += '<p class="msg err">' + esc(error) + "</p>";
    if (!kv) h += '<p class="msg err">Le stockage des états n’est pas branché : les boutons « Envoyé » ne marcheront pas.</p>';
    var list = g[tab];
    if (tab === "envoi" && list.length > 1) h += '<div class="bar"><button class="btn btn--full" style="flex:1" data-act="printall">Imprimer les ' + list.length + " feuilles</button></div>";
    if (!list.length) h += '<p class="empty">' + (busy ? "Chargement…" : tab === "envoi" ? "Rien à envoyer. 👌" : tab === "retrait" ? "Aucun retrait en attente." : "Rien pour l’instant.") + "</p>";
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

  function find(id) { return orders.filter(function (o) { return o.id === id; })[0]; }
  function setState(id, etat, extra) {
    var b = { id: id, etat: etat };
    for (var k in extra || {}) b[k] = extra[k];
    return api("mark", b).then(function (j) {
      if (j._status === 401) return loginView("Reconnectez-vous.");
      if (!j.ok) { toast(j.error || "Erreur, réessayez"); return; }
      var o = find(id); if (o) { o.etat = j.etat; o.suivi = j.suivi; o.le = j.le; o.mail = j.mail; }
      openShip = null; render();
      toast(etat === "envoye" ? (j.mailed ? "Envoyé · client prévenu par e-mail" : "Marqué envoyé") : etat === "retire" ? "Marqué récupéré" : "Remis en attente");
    }).catch(function () { toast("Pas de connexion internet ?"); });
  }

  app.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab],[data-act]"); if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; sessionStorage.setItem("fade_tab", tab); openShip = null; render(); window.scrollTo(0, 0); return; }
    var o = find(t.dataset.id), act = t.dataset.act;
    if (act === "refresh") return load();
    if (act === "printall") return printOrders(groups().envoi);
    if (act === "cancel") { openShip = null; return render(); }
    if (!o) return;
    if (act === "copy") {
      var txt = addrText(o) + (o.tel ? "\nTél. " + o.tel : "");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast("Adresse copiée"); }, function () { window.prompt("Copiez l’adresse :", txt); });
    } else if (act === "print") printOrders([o]);
    else if (act === "ship") { openShip = openShip === o.id ? null : o.id; render(); }
    else if (act === "retire") { t.disabled = true; setState(o.id, "retire"); }
    else if (act === "undo") { t.disabled = true; setState(o.id, "a_faire"); }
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
