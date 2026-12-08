// Page privée « Commandes » (fade-barbers.fr/commandes) : routes /api/admin/*.
// - Les commandes viennent de Stripe (sessions Checkout payées), rien n'est recopié à la main.
// - L'état (envoyé / récupéré, n° de suivi) est gardé dans Cloudflare KV (liaison COMMANDES).
// - Accès par un code (secret ADMIN_CODE) : un cookie signé de 90 jours, réservé à /api/admin.
import { stripe, json } from "./stripe.mjs";
import { layout, esc, send } from "./relances.mjs";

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
    tel: d.phone || "",
    mode,
    adresse: a ? { l1: a.line1 || "", l2: a.line2 || "", cp: a.postal_code || "", ville: a.city || "", pays: a.country || "" } : null,
    relais: ((s.custom_fields || []).find((f) => f.key === "point_relais") || { text: {} }).text?.value || "",
    articles: ((s.line_items && s.line_items.data) || []).map((l) => ({ nom: l.description, qte: l.quantity })),
    total: (s.amount_total || 0) / 100,
    port: ((s.shipping_cost && s.shipping_cost.amount_total) || 0) / 100,
    etat: st.etat || "a_faire",
    suivi: st.suivi || "",
    le: st.le || 0,
    mail: !!st.mail
  };
}

// GET /api/admin/orders
export async function orders(req, env) {
  if (!(await authed(req, env))) return deny();
  try {
    const [list, st] = await Promise.all([paidOrders(env), states(env)]);
    return json({ orders: list.map((s) => shape(s, st[s.id] || {})), kv: !!env.COMMANDES });
  } catch (e) {
    return json({ error: "Impossible de lire les commandes : " + e.message }, 502);
  }
}

function shippedMail(name, no, suivi, mode, cp) {
  const mr = mode === "relais";
  const via = mr ? "Mondial Relay" : "Colissimo suivi";
  const link = mr ? `https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=${encodeURIComponent(suivi)}&codePostal=${encodeURIComponent(cp || "")}`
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
  const st = b.etat === "a_faire" ? { etat: "a_faire", mail: prev.mail || false } : { etat: b.etat, suivi: b.etat === "envoye" ? suivi : "", le: Math.floor(Date.now() / 1000), mail: prev.mail || false };

  // E-mail « votre commande est partie » : seulement avec un n° de suivi, si demandé, et une seule fois.
  let mailed = false;
  const email = ((s.customer_details && s.customer_details.email) || s.customer_email || "").trim();
  if (b.etat === "envoye" && suivi && b.prevenir && !prev.mail && email && env.BREVO_API_KEY) {
    const name = ((s.customer_details && s.customer_details.name) || "").trim().split(/\s+/)[0];
    const mailEnv = { BREVO_API_KEY: env.BREVO_API_KEY, FROM_EMAIL: env.FROM_EMAIL || "contact@fade-barbers.fr" };
    mailed = await send(mailEnv, email, name, shippedMail(name, s.client_reference_id || "", suivi, s.metadata && s.metadata.livraison, (((s.shipping_details || (s.collected_information && s.collected_information.shipping_details) || {}).address) || {}).postal_code), "commande-expediee").catch(() => false);
    if (mailed) st.mail = true;
  }
  await env.COMMANDES.put(key, "", { metadata: st });
  return json({ ok: true, etat: st.etat, suivi: st.suivi || "", le: st.le || 0, mail: st.mail, mailed });
}
