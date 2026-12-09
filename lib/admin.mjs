// Page privée « Commandes » (fade-barbers.fr/commandes) : routes /api/admin/*.
// - Les commandes viennent de Stripe (sessions Checkout payées), rien n'est recopié à la main.
// - L'état (envoyé / récupéré, n° de suivi) est gardé dans Cloudflare KV (liaison COMMANDES).
// - Accès par un code (secret ADMIN_CODE) : un cookie signé de 90 jours, réservé à /api/admin.
import { stripe, json } from "./stripe.mjs";
import { layout, esc, send } from "./relances.mjs";
import * as SC from "./sendcloud.mjs";

const DAY = 86400;
const COOKIE = "fade_admin";
const enc = new TextEncoder();

const same = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

async function sign(code, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode("fade-admin:" + code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function authed(req, env) {
  const code = env.ADMIN_CODE || "";
  if (code.length < 8) return false;
  const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([a-f0-9]{64})`));
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  return same(m[2], await sign(code, m[1]));
}

const deny = () => json({ error: "Connexion demandée" }, 401);

// POST /api/admin/login { code }
export async function login(req, env) {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const code = env.ADMIN_CODE || "";
  let body = {};
  try { body = await req.json(); } catch {}
  const given = typeof body.code === "string" ? body.code.trim() : "";
  if (code.length < 8 || !same(given.toLowerCase(), code.toLowerCase())) {
    await new Promise((r) => setTimeout(r, 900)); // freine les essais au hasard
    return json({ error: "Code incorrect" }, 401);
  }
  const exp = String(Math.floor(Date.now() / 1000) + 90 * DAY);
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
      "Set-Cookie": `${COOKIE}=${exp}.${await sign(code, exp)}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${90 * DAY}${secure}` }
  });
}

// Commandes payées des 365 derniers jours, la plus récente en premier.
async function paidOrders(env) {
  const out = [];
  let after;
  for (let page = 0; page < 10; page++) {
    const params = { status: "complete", limit: 100, "created[gte]": Math.floor(Date.now() / 1000) - 365 * DAY, expand: ["data.line_items"] };
    if (after) params.starting_after = after;
    const list = await stripe(env.STRIPE_SECRET_KEY, "GET", "checkout/sessions", params);
    out.push(...list.data.filter((s) => s.payment_status === "paid"));
    if (!list.has_more || !list.data.length) break;
    after = list.data[list.data.length - 1].id;
  }
  return out;
}

async function states(env) {
  const map = {};
  if (!env.COMMANDES) return map;
  let cursor;
  do {
    const r = await env.COMMANDES.list({ prefix: "o:", cursor });
    for (const k of r.keys) map[k.name.slice(2)] = k.metadata || {};
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return map;
}

function shape(s, st) {
  const d = s.customer_details || {};
  const sh = s.shipping_details || (s.collected_information && s.collected_information.shipping_details) || null;
  const a = (sh && sh.address) || null;
  const mode = (s.metadata && s.metadata.livraison) || (a ? "livraison" : "retrait");
  return {
    id: s.id,
    no: s.client_reference_id || "",
    date: s.created,
    nom: (sh && sh.name) || d.name || "",
    email: d.email || s.customer_email || "",
    tel: d.phone || st.tel || "",
    mode,
    adresse: a ? { l1: a.line1 || "", l2: a.line2 || "", cp: a.postal_code || "", ville: a.city || "", pays: a.country || "" } : null,
    relais: ((s.custom_fields || []).find((f) => f.key === "point_relais") || { text: {} }).text?.value || "",
    articles: ((s.line_items && s.line_items.data) || []).map((l) => ({ nom: l.description, qte: l.quantity })),
    total: (s.amount_total || 0) / 100,
    port: ((s.shipping_cost && s.shipping_cost.amount_total) || 0) / 100,
    etat: st.etat || "a_faire",
    suivi: st.suivi || "",
    le: st.le || 0,
    mail: !!st.mail,
    parcel: st.parcel || "",
    tlink: st.tlink || "",
    transporteur: st.tr || ""
  };
}

// GET /api/admin/orders
export async function orders(req, env) {
  if (!(await authed(req, env))) return deny();
  try {
    const [list, st] = await Promise.all([paidOrders(env), states(env)]);
    // Passage automatique en « livré » : suivi Sendcloud des colis partis depuis moins de 30 jours (8 au plus par visite).
    if (SC.ready(env) && env.COMMANDES) {
      const todo = list.filter((s) => { const x = st[s.id]; return x && x.etat === "envoye" && x.parcel && x.suivi && x.le > Date.now() / 1000 - 30 * DAY; }).slice(0, 8);
      await Promise.all(todo.map(async (s) => {
        if (await SC.delivered(env, st[s.id].suivi)) { st[s.id] = { ...st[s.id], etat: "livre", liv: Math.floor(Date.now() / 1000) }; await env.COMMANDES.put("o:" + s.id, "", { metadata: st[s.id] }); }
      }));
    }
    return json({ orders: list.map((s) => shape(s, st[s.id] || {})), kv: !!env.COMMANDES, sendcloud: SC.ready(env) });
  } catch (e) {
    return json({ error: "Impossible de lire les commandes : " + e.message }, 424);
  }
}

function shippedMail(name, no, suivi, mode, cp, tlink) {
  const mr = mode === "relais" || mode === "livraison";
  const via = mr ? "Mondial Relay" : "colis suivi";
  const link = tlink ? tlink : mr ? `https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=${encodeURIComponent(suivi)}&codePostal=${encodeURIComponent(cp || "")}`
    : `https://www.laposte.fr/outils/suivre-vos-envois?code=${encodeURIComponent(suivi)}`;
  const hello = name ? `Bonjour ${esc(name)},` : "Bonjour,";
  const html = layout(hello,
    [`Bonne nouvelle : votre commande FADE ${esc(no)} vient de partir en ${via}.`, `Numéro de suivi : <b>${esc(suivi)}</b>`],
    "Suivre mon colis", link,
    "Une question ? Répondez simplement à cet e-mail.",
    "Vous recevez cet e-mail car vous avez commandé sur fade-barbers.fr.");
  const text = `${name ? "Bonjour " + name : "Bonjour"},\n\nVotre commande FADE ${no} vient de partir en ${via}.\nNuméro de suivi : ${suivi}\nSuivre le colis : ${link}\n\nUne question ? Répondez à cet e-mail.`;
  return { subject: "Votre commande FADE est partie", html, text };
}

// POST /api/admin/mark { id, etat: "envoye" | "retire" | "a_faire", suivi?, prevenir? }
export async function mark(req, env) {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  if (!(await authed(req, env))) return deny();
  if (!env.COMMANDES) return json({ error: "Stockage non configuré" }, 503);
  let b = {};
  try { b = await req.json(); } catch {}
  const id = typeof b.id === "string" ? b.id : "";
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,}$/.test(id)) return json({ error: "Commande introuvable" }, 400);
  if (!["envoye", "retire", "a_faire"].includes(b.etat)) return json({ error: "État inconnu" }, 400);
  const suivi = typeof b.suivi === "string" ? b.suivi.replace(/\s+/g, "").toUpperCase() : "";
  if (suivi && !/^[A-Z0-9]{8,24}$/.test(suivi)) return json({ error: "Numéro de suivi invalide (lettres et chiffres seulement)." }, 400);

  let s;
  try { s = await stripe(env.STRIPE_SECRET_KEY, "GET", `checkout/sessions/${id}`, {}); } catch (e) { return json({ error: "Commande introuvable" }, 404); }
  if (s.payment_status !== "paid") return json({ error: "Commande non payée" }, 400);

  const key = "o:" + id;
  const prev = (await env.COMMANDES.getWithMetadata(key)).metadata || {};
  const keep = { parcel: prev.parcel, tlink: prev.tlink, tr: prev.tr };
  const st = b.etat === "a_faire" ? { ...keep, etat: "a_faire", suivi: prev.parcel ? prev.suivi : "", mail: prev.mail || false } : { ...keep, etat: b.etat, suivi: b.etat === "envoye" ? suivi : "", le: Math.floor(Date.now() / 1000), mail: prev.mail || false };

  // E-mail « votre commande est partie » : seulement avec un n° de suivi, si demandé, et une seule fois.
  let mailed = false;
  const email = ((s.customer_details && s.customer_details.email) || s.customer_email || "").trim();
  if (b.etat === "envoye" && suivi && b.prevenir && !prev.mail && email && env.BREVO_API_KEY) {
    const name = ((s.customer_details && s.customer_details.name) || "").trim().split(/\s+/)[0];
    const mailEnv = { BREVO_API_KEY: env.BREVO_API_KEY, FROM_EMAIL: env.FROM_EMAIL || "contact@fade-barbers.fr" };
    mailed = await send(mailEnv, email, name, shippedMail(name, s.client_reference_id || "", suivi, s.metadata && s.metadata.livraison, (((s.shipping_details || (s.collected_information && s.collected_information.shipping_details) || {}).address) || {}).postal_code, prev.tlink), "commande-expediee").catch(() => false);
    if (mailed) st.mail = true;
  }
  await env.COMMANDES.put(key, "", { metadata: st });
  return json({ ok: true, etat: st.etat, suivi: st.suivi || "", le: st.le || 0, mail: st.mail, mailed });
}

// --- Étiquettes Sendcloud -------------------------------------------------
async function order(env, id) {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,}$/.test(id || "")) throw Object.assign(new Error("Commande introuvable"), { status: 400 });
  const s = await stripe(env.STRIPE_SECRET_KEY, "GET", `checkout/sessions/${id}`, { expand: ["line_items"] });
  if (s.payment_status !== "paid") throw Object.assign(new Error("Commande non payée"), { status: 400 });
  const prev = env.COMMANDES ? ((await env.COMMANDES.getWithMetadata("o:" + id)).metadata || {}) : {};
  return { o: shape(s, prev), prev };
}
const fail = (e) => { console.error("admin:", e && e.stack || e); return json({ error: (e && e.message) || "Erreur inconnue (" + String(e) + ")" }, (e && e.status === 504 ? 424 : e && e.status === 502 ? 424 : e && e.status) || 424); }; // 424 et pas 502/504 : Cloudflare remplace ces codes par sa propre page d'erreur et cache le vrai message

// GET /api/admin/points?id=cs_… : points relais proches du client.
export async function relayPoints(req, env) {
  if (!(await authed(req, env))) return deny();
  try {
    const q = new URL(req.url).searchParams;
    const { o } = await order(env, q.get("id"));
    // ?domicile=1 : seulement le prix et le transporteur de l'étiquette à domicile, affichés avant « Créer ».
    if (q.get("domicile")) { const d = await SC.pickOption(env, { ...o, mode: o.mode === "relais" ? "livraison" : o.mode }); return json({ points: [], prix: d.prix, transporteur: d.name }); }
    const opt = await SC.pickOption(env, { ...o, mode: "relais" });
    return json({ points: await SC.points(env, o, opt.carrier), prix: opt.prix, transporteur: opt.name });
  } catch (e) { return fail(e); }
}

// Numéro saisi à la main : 06 12 34 56 78 -> +33612345678 (format international attendu par Sendcloud). null si invalide.
export function normPhone(t) {
  let n = String(t || "").replace(/[\s.\-()]/g, "");
  if (/^0[1-9]\d{8}$/.test(n)) n = "+33" + n.slice(1);
  else if (/^00\d{8,14}$/.test(n)) n = "+" + n.slice(2);
  return /^\+\d{8,15}$/.test(n) ? n : null;
}

// POST /api/admin/label { id, point?, tel? } : crée l'étiquette payante (une seule fois par commande).
export async function label(req, env) {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  if (!(await authed(req, env))) return deny();
  if (!env.COMMANDES) return json({ error: "Stockage non configuré" }, 503);
  let b = {};
  try { b = await req.json(); } catch {}
  try {
    const { o, prev } = await order(env, b.id);
    if (prev.parcel) return json({ ok: true, parcel: prev.parcel, suivi: prev.suivi || "", deja: true });
    if (!o.tel) {
      const tel = normPhone(b.tel);
      if (!tel) throw Object.assign(new Error(b.tel ? "Numéro de téléphone invalide (ex. 06 12 34 56 78)." : "Il manque le téléphone du client : Mondial Relay l'exige."), { status: 400 });
      o.tel = tel; prev.tel = tel;
    }
    const l = await SC.createLabel(env, o, typeof b.point === "string" ? b.point : "");
    const st = { ...prev, etat: prev.etat || "a_faire", parcel: l.parcel, suivi: l.suivi, tlink: (l.tlink || "").slice(0, 300), tr: (l.transporteur || "").slice(0, 60) };
    await env.COMMANDES.put("o:" + o.id, "", { metadata: st });
    return json({ ok: true, parcel: l.parcel, suivi: l.suivi, tlink: st.tlink, transporteur: st.tr, prix: l.prix });
  } catch (e) { return fail(e); }
}

// GET /api/admin/pdf?parcel=123[&format=A4] : le PDF de l'étiquette.
export async function pdf(req, env) {
  if (!(await authed(req, env))) return deny();
  const q = new URL(req.url).searchParams;
  if (!/^\d{1,15}$/.test(q.get("parcel") || "")) return json({ error: "Étiquette introuvable" }, 400);
  try { return await SC.labelPdf(env, q.get("parcel"), q.get("format")); } catch (e) { return fail(e); }
}

// GET /api/admin/diag : vérifie le branchement Sendcloud (offres et prix pour une coloration), sans rien acheter.
export async function diag(req, env) {
  if (!(await authed(req, env))) return deny();
  if (new URL(req.url).searchParams.get("etranger")) return json(await SC.diagAbroad(env));
  return json(await SC.diag(env));
}

// POST /api/admin/essai {} : étiquette d'essai gratuite (transporteur de test Sendcloud) ; { annuler: "123" } : l'annule.
export async function essai(req, env) {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  if (!(await authed(req, env))) return deny();
  let b = {};
  try { b = await req.json(); } catch {}
  try {
    if (b.annuler) {
      if (!/^\d{1,15}$/.test(String(b.annuler))) return json({ error: "Étiquette introuvable" }, 400);
      return json(await SC.cancelTestLabel(env, String(b.annuler)));
    }
    return json(await SC.testLabel(env));
  } catch (e) { return fail(e); }
}
