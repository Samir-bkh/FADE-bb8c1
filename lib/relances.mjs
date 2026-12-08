// FADE : e-mails automatiques, lancés toutes les heures par la route /api/relances du site
// (elle-même appelée par le petit Worker « fade-relances », voir workers/reveil.mjs).
// Utilise la clé Stripe du site (lecture des sessions Checkout) : pas de deuxième clé Stripe.
//  1. Panier abandonné : le client a coché « M'envoyer un e-mail si je ne termine pas ma commande » dans le panier ;
//     la page Stripe ferme 2 h après ; s'il n'a pas acheté entre-temps, il reçoit UN e-mail avec son panier.
//  2. Rappel de rachat : les commandes payées il y a JOURS jours (défaut 28 = 4 semaines) reçoivent
//     UN e-mail « Votre coloration touche à sa fin ? ». Une journée à la fois : un seul rappel par client.
//  3. Liste « Clients FADE » dans Brevo : tous les clients y sont ajoutés, pour annoncer les nouveaux
//     produits avec une campagne Brevo (Marketing > Campagnes), qui contient un lien de désinscription.
//
// Réglages dans Cloudflare (Workers & Pages > fade-barbers > Paramètres > Variables et secrets) :
//   STRIPE_SECRET_KEY  (secret)  la clé Stripe du site
//   BREVO_API_KEY      (secret)  clé API Brevo (envoi des e-mails)
//   RELANCES_TOKEN     (secret)  code partagé avec le Worker fade-relances (personne d'autre ne peut lancer les envois)
//   FROM_EMAIL         adresse d'envoi (défaut contact@fade-barbers.fr, domaine validé dans Brevo)
//   JOURS              délai du rappel de rachat après l'achat (défaut 28 = 4 semaines)
//   STOP               adresses qui ont répondu STOP, séparées par des virgules
// Sans clé Stripe ou Brevo, il ne fait rien.

const SITE = "https://fade-barbers.fr";
const HOUR = 3600, DAY = 86400;
const LIST = "Clients FADE";

// Vérification sans rien envoyer : la clé Stripe peut-elle lire les commandes, la clé Brevo marche-t-elle,
// l'expéditeur est-il validé ? Ne renvoie aucune donnée client.
export async function check(env) {
  const from = env.FROM_EMAIL || "contact@fade-barbers.fr";
  const out = { stripe: "clé absente", brevo: "clé absente", expediteur: "inconnu" };
  if (env.STRIPE_SECRET_KEY) {
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions?limit=1", { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
    out.stripe = r.ok ? "ok" : "refus " + r.status;
  }
  if (env.BREVO_API_KEY) {
    const H = { "api-key": env.BREVO_API_KEY, accept: "application/json" };
    const a = await fetch("https://api.brevo.com/v3/account", { headers: H });
    out.brevo = a.ok ? "ok" : "refus " + a.status;
    if (a.ok) {
      const s = await fetch("https://api.brevo.com/v3/senders", { headers: H });
      const list = s.ok ? ((await s.json()).senders || []) : [];
      const me = list.find((x) => String(x.email).toLowerCase() === from);
      out.expediteur = !s.ok ? "refus " + s.status : !me ? "absent" : me.active ? "actif" : "inactif";
    }
  }
  return out;
}

export async function tick(env, now = Date.now()) {
  env = { STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY, BREVO_API_KEY: env.BREVO_API_KEY, FROM_EMAIL: env.FROM_EMAIL || "contact@fade-barbers.fr", JOURS: env.JOURS, STOP: env.STOP };
  if (!env.STRIPE_SECRET_KEY || !env.BREVO_API_KEY) return { skipped: "réglages manquants" };
  const out = {};
  out.paniers = await recover(env, now);
  if (new Date(now).getUTCHours() !== 8) return out; // le reste : une fois par jour, le matin
  out.rachat = await reorder(env, now);
  out.clients = await syncClients(env, now).catch(() => "erreur");
  return out;
}

// 3. Clients payés des 400 derniers jours → liste Brevo « Clients FADE » (mise à jour sans doublon).
export async function syncClients(env, now = Date.now()) {
  const paid = (await sessions(env, { status: "complete", "created[gte]": String(Math.floor(now / 1000) - 400 * DAY) }))
    .filter((s) => s.payment_status === "paid" && emailOf(s));
  if (!paid.length) return 0;
  const H = { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" };
  const lists = await (await fetch("https://api.brevo.com/v3/contacts/lists?limit=50", { headers: H })).json();
  let id = ((lists.lists || []).find((l) => l.name === LIST) || {}).id;
  if (!id) {
    const folders = await (await fetch("https://api.brevo.com/v3/contacts/folders?limit=10", { headers: H })).json();
    let folderId = ((folders.folders || [])[0] || {}).id;
    if (!folderId) folderId = (await (await fetch("https://api.brevo.com/v3/contacts/folders", { method: "POST", headers: H, body: JSON.stringify({ name: "FADE" }) })).json()).id;
    id = (await (await fetch("https://api.brevo.com/v3/contacts/lists", { method: "POST", headers: H, body: JSON.stringify({ name: LIST, folderId }) })).json()).id;
  }
  const seen = new Map();
  for (const s of paid) seen.set(emailOf(s), firstName(s.customer_details || {}));
  const send = (withName) => fetch("https://api.brevo.com/v3/contacts/import", {
    method: "POST", headers: H,
    body: JSON.stringify({ listIds: [id], updateExistingContacts: true, emptyContactsAttributes: false,
      jsonBody: [...seen].map(([email, name]) => ({ email, attributes: withName && name ? { PRENOM: name } : {} })) })
  });
  let res = await send(true);
  if (!res.ok) res = await send(false); // si l'attribut PRENOM n'existe pas dans le compte Brevo
  return res.ok ? seen.size : "erreur " + res.status;
}

const stopList = (env) => new Set(String(env.STOP || "").toLowerCase().split(/[\s,;]+/).filter(Boolean));
const firstName = (c) => (c.name || "").trim().split(/\s+/)[0];
const emailOf = (s) => ((s.customer_details && s.customer_details.email) || s.customer_email || "").trim().toLowerCase();

async function sessions(env, params) {
  const all = [];
  let after = "";
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ limit: "100", ...params });
    if (after) q.set("starting_after", after);
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions?" + q, { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
    if (!res.ok) throw new Error("Stripe " + res.status);
    const list = await res.json();
    all.push(...list.data);
    if (!list.has_more || !list.data.length) break;
    after = list.data[list.data.length - 1].id;
  }
  return all;
}

// 1. Panier abandonné : pages créées il y a 2 à 3 h (fermées dans la dernière heure), jamais payées.
export async function recover(env, now = Date.now()) {
  const t = Math.floor(now / 1000), stop = stopList(env);
  const expired = await sessions(env, { status: "expired", "created[gte]": String(t - 3 * HOUR), "created[lt]": String(t - 2 * HOUR) });
  // Ceux qui ont fini par acheter depuis (même sur une autre page) ne reçoivent rien.
  const bought = new Set((await sessions(env, { status: "complete", "created[gte]": String(t - 3 * HOUR) })).map(emailOf));
  const seen = new Set();
  let sent = 0;
  for (const s of expired) {
    // Seulement les clients qui ont coché « M'envoyer un e-mail… » dans le panier (metadata.relance).
    const m = s.metadata || {}, email = emailOf(s);
    const ok = m.relance === "oui" && /^[\w-]+:\d+(,[\w-]+:\d+)*$/.test(m.panier || "");
    const url = ok ? `${SITE}/?panier=${encodeURIComponent(m.panier)}&utm_source=relance&utm_medium=email` : "";
    if (!ok || !email || seen.has(email) || bought.has(email) || stop.has(email)) continue;
    seen.add(email);
    if (await send(env, email, firstName(s.customer_details || {}), cartMail(firstName(s.customer_details || {}), url), "panier-abandonne")) sent++;
  }
  return sent;
}

// 2. Rappel de rachat : commandes payées il y a JOURS jours (fenêtre d'une journée).
export async function reorder(env, now = Date.now()) {
  const days = Number(env.JOURS) || 28, stop = stopList(env);
  const end = Math.floor(now / 1000) - days * DAY;
  const paid = await sessions(env, { status: "complete", "created[gte]": String(end - DAY), "created[lt]": String(end) });
  const seen = new Set();
  let sent = 0;
  for (const s of paid) {
    const email = emailOf(s);
    if (s.payment_status !== "paid" || !email || seen.has(email) || stop.has(email)) continue;
    seen.add(email);
    const name = firstName(s.customer_details || {});
    if (await send(env, email, name, mail(name, days), "rappel-rachat")) sent++;
  }
  return sent;
}

export const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

export function layout(hello, lines, button, link, note, footer) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f5f5f7;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#111">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
<p style="font-size:20px;font-weight:700;letter-spacing:4px;margin:0 0 24px">FADE</p>
<div style="background:#fff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 16px;font-size:16px">${hello}</p>
${lines.map((l) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${l}</p>`).join("\n")}
<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:600;padding:14px 22px;border-radius:12px">${button}</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#6e6e73">${note}</p>
</div>
<p style="font-size:12px;line-height:1.5;color:#6e6e73;margin:20px 4px 0">${footer}</p>
</div></body></html>`;
}

export function cartMail(name, url) {
  const hello = name ? `Bonjour ${esc(name)},` : "Bonjour,";
  const html = layout(hello,
    ["Votre commande FADE n'a pas été finalisée. Votre panier est gardé : vous pouvez la reprendre là où vous l'avez laissée."],
    "Reprendre ma commande", url,
    "Livraison offerte en France dès 100 €, retrait gratuit au salon d'Annemasse. Une question ? Répondez simplement à cet e-mail.",
    "Vous recevez cet e-mail car vous l'avez demandé dans votre panier sur fade-barbers.fr. C'est le seul envoi pour cette commande.");
  const text = `${name ? "Bonjour " + name : "Bonjour"},\n\nVotre commande FADE n'a pas été finalisée. Vous pouvez la reprendre ici :\n${url}\n\nLivraison offerte en France dès 100 €, retrait gratuit au salon d'Annemasse. Une question ? Répondez à cet e-mail.\n\nVous recevez cet e-mail car vous l'avez demandé dans votre panier. C'est le seul envoi pour cette commande.`;
  return { subject: "Votre commande FADE vous attend", html, text };
}

export function mail(name, days) {
  const link = `${SITE}/produit-coloration-noir?utm_source=rappel&utm_medium=email`;
  const weeks = Math.round(days / 7);
  const hello = name ? `Bonjour ${esc(name)},` : "Bonjour,";
  const html = layout(hello,
    [`Vous avez commandé chez FADE il y a environ ${weeks} semaines. Si votre flacon de Coloration Noir arrive au bout, vous pouvez en reprendre un en deux minutes.`],
    "Reprendre ma coloration", link,
    "Livraison offerte en France dès 100 €, retrait gratuit au salon d'Annemasse. Une question ? Répondez simplement à cet e-mail.",
    "Vous recevez ce rappel parce que vous avez commandé sur fade-barbers.fr. Pour ne plus recevoir d'e-mail de notre part, répondez « STOP ».");
  const text = `${name ? "Bonjour " + name : "Bonjour"},\n\nVous avez commandé chez FADE il y a environ ${weeks} semaines. Si votre flacon de Coloration Noir arrive au bout, vous pouvez en reprendre un ici :\n${link}\n\nLivraison offerte en France dès 100 €, retrait gratuit au salon d'Annemasse. Une question ? Répondez à cet e-mail.\n\nPour ne plus recevoir d'e-mail de notre part, répondez STOP.`;
  return { subject: "Votre coloration FADE touche à sa fin ?", html, text };
}

export async function send(env, email, name, m, tag) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "FADE Barbers", email: env.FROM_EMAIL },
      replyTo: { email: env.FROM_EMAIL },
      to: [{ email, name: name || undefined }],
      subject: m.subject, htmlContent: m.html, textContent: m.text,
      tags: [tag]
    })
  });
  return res.ok;
}
