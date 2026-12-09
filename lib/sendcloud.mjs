// Sendcloud (API v3) : étiquettes d'expédition payées sur le compte Sendcloud de FADE.
// Clés : secrets Cloudflare SENDCLOUD_PUBLIC_KEY et SENDCLOUD_SECRET_KEY (jamais envoyées au navigateur).
// Doc : https://sendcloud.dev (shipments/announce, shipping-options, service-points, parcels/{id}/documents, parcels/tracking).
import catalog from "../assets/js/products.js";

const API = "https://panel.sendcloud.sc/api/v3/";
const API2 = "https://panel.sendcloud.sc/api/v2/"; // ancienne API, seulement pour relire / annuler une étiquette d'essai
const EU = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MC", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"];
// Expéditeur imprimé sur l'étiquette (le compte Sendcloud a la même adresse).
const FROM = { name: "FADE Barbers", company_name: "FADE Barbers", address_line_1: "1 allée François Truffaut", postal_code: "74100", city: "Annemasse", country_code: "FR" };

export const ready = (env) => !!(env.SENDCLOUD_PUBLIC_KEY && env.SENDCLOUD_SECRET_KEY);

async function sc(env, method, path, { query, body, accept, base } = {}) {
  if (!ready(env)) throw Object.assign(new Error("Sendcloud n'est pas branché (clés manquantes)."), { status: 503 });
  const url = (base || API) + path + (query ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== "")).toString() : "");
  const res = await fetch(url, {
    method,
    headers: { Authorization: "Basic " + btoa(env.SENDCLOUD_PUBLIC_KEY + ":" + env.SENDCLOUD_SECRET_KEY), Accept: accept || "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (accept && accept !== "application/json") {
    if (!res.ok) throw Object.assign(new Error("Étiquette introuvable chez Sendcloud (" + res.status + ")"), { status: 502 });
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 409) {
    const e = (data.errors && data.errors[0]) || data.error || {};
    const msg = e.detail || e.message || e.title || "erreur " + res.status;
    throw Object.assign(new Error("Sendcloud : " + msg + (e.source && e.source.pointer ? " (" + e.source.pointer + ")" : "")), { status: 502, sc: data });
  }
  return data;
}

// Poids du colis (kg) : somme des produits (products[].poids × quantité) + 100 g d'emballage ; 500 g si un article est inconnu.
export function weightKg(articles) {
  const norm = (t) => String(t || "").replace(/[\s  ]+/g, " ").trim().toLowerCase();
  const byName = Object.fromEntries(((catalog && catalog.products) || []).map((p) => [norm(p.name), p.poids || 0]));
  const g = (articles || []).reduce((s, l) => s + (byName[norm(l.nom)] || 500) * (l.qte || 1), 0);
  return ((g + 100) / 1000).toFixed(3); // + 100 g d'emballage par colis (marge : mieux vaut un peu trop que pas assez)
}

function toAddress(o) {
  const a = o.adresse || {};
  return { name: o.nom || "Client", address_line_1: a.l1 || "", address_line_2: a.l2 || undefined, postal_code: a.cp || "", city: a.ville || "", country_code: a.pays || "FR",
    email: o.email || undefined, phone_number: o.tel || undefined };
}

// Choix de l'offre de transport : Mondial Relay (point relais et domicile) ; la moins chère sinon (ex. Monaco, Europe).
export async function pickOption(env, o) {
  const relay = o.mode === "relais";
  const to = toAddress(o);
  const r = await sc(env, "POST", "shipping-options", { body: {
    from_address: { country_code: "FR", postal_code: FROM.postal_code, city: FROM.city, address_line_1: FROM.address_line_1 },
    to_address: { country_code: to.country_code, postal_code: to.postal_code, city: to.city, address_line_1: to.address_line_1 },
    parcels: [{ weight: { value: weightKg(o.articles), unit: "kg" } }],
    functionalities: { last_mile: relay ? "service_point" : "home_delivery" },
    calculate_quotes: true
  } });
  const all = (r.data || []).filter((x) => x && x.code && !/letter/i.test(x.code));
  const want = /mondial/i;
  const price = (x) => { const q = x.quotes && x.quotes[0] && x.quotes[0].price && x.quotes[0].price.total; return q ? Number(q.value) : 999; };
  const pool = all.filter((x) => want.test(x.carrier && x.carrier.code || x.code)).length ? all.filter((x) => want.test(x.carrier && x.carrier.code || x.code)) : all;
  pool.sort((a, b) => price(a) - price(b));
  if (o._all) return all.sort((a, b) => price(a) - price(b)).map((x) => ({ code: x.code, name: x.name, carrier: x.carrier && x.carrier.code, contract: x.contract && x.contract.id, prix: price(x) < 999 ? price(x) : null }));
  if (!pool.length) throw Object.assign(new Error("Aucune offre de transport Sendcloud pour cette adresse."), { status: 502 });
  const x = pool[0];
  return { code: x.code, name: x.name, carrier: x.carrier && x.carrier.code, contract: x.contract && x.contract.id, prix: price(x) < 999 ? price(x) : null };
}

// Points relais proches du client (Mondial Relay).
export async function points(env, o, carrier) {
  const a = o.adresse || {};
  const r = await sc(env, "GET", "service-points", { query: { country_code: a.pays || "FR", carrier_code: carrier, address: [a.l1, a.cp, a.ville].filter(Boolean).join(", "), limit: 8, radius: 10000 } });
  return ((r.data && r.data.results) || []).filter((p) => !p.is_expired).map((p) => ({ id: String(p.id), nom: p.name,
    adresse: [p.address && p.address.house_number, p.address && p.address.street].filter(Boolean).join(" ") + ", " + [p.address && p.address.postal_code, p.address && p.address.city].filter(Boolean).join(" "),
    type: p.general_shop_type, km: p.distance != null ? Math.round(p.distance / 100) / 10 : null }));
}

// Crée l'étiquette (payante). external_reference_id = n° de session Stripe : un double appui ne crée pas 2 étiquettes (409 = déjà créée).
export async function createLabel(env, o, pointId) {
  if (!EU.includes((o.adresse && o.adresse.pays) || "FR")) throw Object.assign(new Error("Hors Union européenne : étiquette à faire à la main (douane)."), { status: 400 });
  if (!o.adresse) throw Object.assign(new Error("Pas d'adresse : commande en retrait au salon."), { status: 400 });
  if (o.mode === "relais" && !pointId) throw Object.assign(new Error("Choisissez d'abord le point relais."), { status: 400 });
  return announce(env, o, await pickOption(env, o), pointId);
}

async function announce(env, o, opt, pointId) {
  const body = {
    external_reference_id: String(o.id).slice(0, 64), // Sendcloud refuse plus de 64 caractères (les n° de session Stripe en font 66)
    order_number: o.no || undefined,
    from_address: env.SENDCLOUD_SENDER_ID ? { sender_address_id: Number(env.SENDCLOUD_SENDER_ID) } : FROM,
    to_address: toAddress(o),
    ship_with: { type: "shipping_option_code", properties: { shipping_option_code: opt.code, ...(opt.contract ? { contract_id: opt.contract } : {}) } },
    parcels: [{ weight: { value: weightKg(o.articles), unit: "kg" } }],
    total_order_price: { value: o.total.toFixed(2), currency: "EUR" },
    label_details: { mime_type: "application/pdf", dpi: 72 }
  };
  if (pointId) body.to_service_point = { id: String(pointId) };
  const r = await sc(env, "POST", "shipments/announce", { body });
  const d = r.data || {};
  const p = (d.parcels || [])[0] || {};
  const failed = (p.status && /FAIL|ERROR/i.test(p.status.code || "")) || (d.errors && d.errors.length && !p.tracking_number);
  if (failed || !p.id) {
    const e = (d.errors && d.errors[0]) || {};
    throw Object.assign(new Error("Sendcloud n'a pas créé l'étiquette : " + (e.detail || e.message || (p.status && p.status.message) || "raison inconnue " + JSON.stringify(d).slice(0, 300))), { status: 502 });
  }
  return { parcel: String(p.id), suivi: p.tracking_number || (p.tracking_numbers && p.tracking_numbers[0] && p.tracking_numbers[0].tracking_number) || "",
    tlink: p.tracking_url || "", transporteur: opt.name || opt.carrier || "", prix: opt.prix };
}

// PDF de l'étiquette au format 10 × 15 cm (A6), pour une imprimante à étiquettes.
export async function labelPdf(env, parcel, size) {
  const r = await sc(env, "GET", `parcels/${encodeURIComponent(parcel)}/documents/label`, { query: { paper_size: size === "A4" ? "A4" : "A6" }, accept: "application/pdf" });
  return new Response(r.body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="etiquette-${parcel}.pdf"`, "Cache-Control": "private, no-store" } });
}

// Livré ? (suivi Sendcloud, phase « delivered »)
export async function delivered(env, suivi) {
  try {
    const r = await sc(env, "GET", `parcels/tracking/${encodeURIComponent(suivi)}`, { query: { exclude_informative_events: true } });
    const ev = (r.data && r.data.events) || r.events || [];
    return ev.some((e) => e.phase === "delivered" || /DELIVERED/i.test(e.status_type || ""));
  } catch { return false; }
}

// Diagnostic (page Commandes, connecté) : offres disponibles et prix pour un colis type, sans rien créer.
export async function diag(env) {
  const sample = (mode) => ({ mode, nom: "Test", adresse: { l1: "10 rue de la République", cp: "69002", ville: "Lyon", pays: "FR" }, articles: [{ nom: "Coloration Noir 60 ml", qte: 1 }] });
  const out = { cles: ready(env) };
  for (const mode of ["relais", "livraison"]) {
    try { out[mode] = await pickOption(env, sample(mode)); out[mode + "_toutes"] = await pickOption(env, { ...sample(mode), _all: true }); } catch (e) { out[mode] = { erreur: e.message }; }
  }
  try { out.points = (await points(env, sample("relais"), out.relais && out.relais.carrier)).slice(0, 3); } catch (e) { out.points = { erreur: e.message }; }
  // Tous les transporteurs à domicile (France), du moins cher au plus cher, pour 200 g et 650 g.
  for (const [k, art] of [["domicile_200g", [{ nom: "Coloration Noir 60 ml", qte: 1 }]], ["domicile_650g", [{ nom: "Kit Airbrush", qte: 1 }]]]) {
    try { out[k] = await pickOption(env, { ...sample("livraison"), articles: art, _all: true }); } catch (e) { out[k] = { erreur: e.message }; }
  }
  return out;
}


// Étiquette d'essai (page Commandes) : même chemin qu'une vraie étiquette, mais avec le transporteur de test
// de Sendcloud (gratuit, jamais transmis à un vrai transporteur). Colis fictif adressé au salon.
const ESSAI = "ESSAI-FADE";
export async function testLabel(env) {
  const etapes = [];
  const o = { id: "essai-" + Date.now(), no: ESSAI, mode: "livraison", nom: "Essai FADE", total: 26.99,
    adresse: { l1: FROM.address_line_1, cp: FROM.postal_code, ville: FROM.city, pays: "FR" }, articles: [{ nom: "Coloration Noir 60 ml", qte: 1 }] };
  const all = await pickOption(env, { ...o, _all: true });
  etapes.push({ etape: "Connexion à Sendcloud", ok: true, detail: all.length + " offres de transport lues" });
  const opt = all.find((x) => x.code === "test_carrier:national") || all.find((x) => /^test_carrier/.test(x.code) && !/cod/i.test(x.code));
  if (!opt) throw Object.assign(new Error("Le transporteur de test Sendcloud n'est pas proposé sur ce compte."), { status: 502 });
  const l = await announce(env, o, opt, "");
  etapes.push({ etape: "Création de l'étiquette", ok: true, detail: "colis n° " + l.parcel + " (transporteur de test, gratuit)" });
  etapes.push({ etape: "Numéro de suivi", ok: !!l.suivi, detail: l.suivi || "pas de numéro renvoyé" });
  let pdf = 0;
  for (let i = 0; i < 4 && !pdf; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1500));
    try {
      const b = new Uint8Array(await (await labelPdf(env, l.parcel)).arrayBuffer());
      if (b.length > 200 && String.fromCharCode(...b.slice(0, 4)) === "%PDF") pdf = b.length;
    } catch {}
  }
  etapes.push({ etape: "PDF de l'étiquette", ok: !!pdf, detail: pdf ? Math.max(1, Math.round(pdf / 1024)) + " Ko, format 10 × 15 cm" : "PDF pas encore disponible" });
  return { ok: !!pdf && !!l.suivi, parcel: l.parcel, suivi: l.suivi, etapes };
}

// Annule une étiquette d'essai, et seulement elle (vérifie qu'elle porte bien la référence ESSAI-FADE).
export async function cancelTestLabel(env, parcel) {
  const r = await sc(env, "GET", `parcels/${encodeURIComponent(parcel)}`, { base: API2 });
  const p = r.parcel || {};
  if (p.order_number !== ESSAI) throw Object.assign(new Error("Ce n'est pas une étiquette d'essai : rien n'a été annulé."), { status: 400 });
  const c = await sc(env, "POST", `parcels/${encodeURIComponent(parcel)}/cancel`, { base: API2 });
  return { ok: true, message: c.message || c.status || "annulée" };
}

// Diagnostic étranger (GET /api/admin/diag?etranger=1) : prix réels des étiquettes hors de France, sans rien acheter.
// Pour chaque pays : la moins chère et l'offre Mondial Relay, pour une coloration (200 g) et un kit (700 g), à domicile et en point relais.
const ABROAD = {
  MC: ["Boulevard des Moulins 1", "98000", "Monaco"], BE: ["Rue Neuve 1", "1000", "Bruxelles"], LU: ["Avenue de la Liberté 1", "1930", "Luxembourg"],
  DE: ["Invalidenstraße 1", "10115", "Berlin"], NL: ["Damrak 1", "1012 LG", "Amsterdam"], ES: ["Calle Mayor 1", "28013", "Madrid"],
  IT: ["Via del Corso 1", "00186", "Roma"], PT: ["Rua Augusta 1", "1100-048", "Lisboa"], AT: ["Graben 1", "1010", "Wien"],
  CH: ["Rue du Mont-Blanc 1", "1201", "Genève"], GB: ["10 Downing Street", "SW1A 2AA", "London"]
};
export async function diagAbroad(env) {
  const out = {};
  const best = (list) => {
    const priced = list.filter((x) => x.prix != null && !/^test_carrier/.test(x.code));
    const mr = priced.find((x) => /mondial/i.test(x.code));
    return { moins_cher: priced[0] ? priced[0].name + " : " + priced[0].prix + " €" : "aucune offre", mondial_relay: mr ? mr.name + " : " + mr.prix + " €" : "non" };
  };
  await Promise.all(Object.entries(ABROAD).map(async ([pays, [l1, cp, ville]]) => {
    const r = {};
    for (const [k, mode, art] of [["domicile_200g", "livraison", "Coloration Noir 60 ml"], ["domicile_700g", "livraison", "Kit Airbrush"], ["relais_700g", "relais", "Kit Airbrush"]]) {
      try { r[k] = best(await pickOption(env, { mode, adresse: { l1, cp, ville, pays }, articles: [{ nom: art, qte: 1 }], _all: true })); }
      catch (e) { r[k] = { erreur: e.message }; }
    }
    out[pays] = r;
  }));
  return out;
}
