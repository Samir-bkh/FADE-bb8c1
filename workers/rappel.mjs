// FADE : e-mail de rappel de rachat (Worker Cloudflare « fade-rappel », lancé chaque matin).
// Chaque jour, il cherche dans Stripe les commandes payées il y a JOURS jours (une journée à la fois,
// donc chaque client ne reçoit le rappel qu'une seule fois) et envoie un e-mail via Brevo.
//
// Réglages dans Cloudflare (Workers > fade-rappel > Paramètres > Variables) :
//   STRIPE_SECRET_KEY  (secret)  clé restreinte Stripe, lecture des sessions Checkout
//   BREVO_API_KEY      (secret)  clé API Brevo
//   FROM_EMAIL         adresse d'envoi, ex. contact@fade-barbers.fr (domaine validé dans Brevo)
//   JOURS              délai après l'achat (défaut 42 = 6 semaines)
//   STOP               adresses qui ont répondu STOP, séparées par des virgules
// Sans clé Stripe ou Brevo, il ne fait rien.

const SITE = "https://fade-barbers.fr";
const DAY = 86400;

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(run(env, event.scheduledTime)); },
  async fetch() { return new Response("FADE rappel de rachat : actif (envoi chaque matin).", { headers: { "content-type": "text/plain; charset=utf-8" } }); }
};

export async function run(env, now = Date.now()) {
  if (!env.STRIPE_SECRET_KEY || !env.BREVO_API_KEY || !env.FROM_EMAIL) return { sent: 0, skipped: "réglages manquants" };
  const days = Number(env.JOURS) || 42;
  const end = Math.floor(now / 1000) - days * DAY, start = end - DAY;
  const stop = new Set(String(env.STOP || "").toLowerCase().split(/[\s,;]+/).filter(Boolean));
  const seen = new Set();
  let sent = 0, after = "";
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ limit: "100", status: "complete", "created[gte]": String(start), "created[lt]": String(end) });
    if (after) q.set("starting_after", after);
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions?" + q, { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
    if (!res.ok) throw new Error("Stripe " + res.status);
    const list = await res.json();
    for (const s of list.data) {
      const c = s.customer_details || {}, email = (c.email || "").trim().toLowerCase();
      if (s.payment_status !== "paid" || !email || seen.has(email) || stop.has(email)) continue;
      seen.add(email);
      if (await send(env, email, (c.name || "").trim().split(/\s+/)[0], days)) sent++;
    }
    if (!list.has_more || !list.data.length) break;
    after = list.data[list.data.length - 1].id;
  }
  return { sent };
}

const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

export function mail(name, days) {
  const link = `${SITE}/produit-coloration-noir?utm_source=rappel&utm_medium=email`;
  const weeks = Math.round(days / 7);
  const hello = name ? `Bonjour ${esc(name)},` : "Bonjour,";
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f5f5f7;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#111">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
<p style="font-size:20px;font-weight:700;letter-spacing:4px;margin:0 0 24px">FADE</p>
<div style="background:#fff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 16px;font-size:16px">${hello}</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5">Vous avez commandé chez FADE il y a environ ${weeks} semaines. Si votre flacon de Coloration Noir arrive au bout, vous pouvez en reprendre un en deux minutes.</p>
<p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:600;padding:14px 22px;border-radius:12px">Reprendre ma coloration</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#6e6e73">Livraison offerte en France dès 60 €, retrait gratuit au salon d'Annemasse. Une question ? Répondez simplement à cet e-mail.</p>
</div>
<p style="font-size:12px;line-height:1.5;color:#6e6e73;margin:20px 4px 0">Vous recevez ce rappel unique parce que vous avez commandé sur fade-barbers.fr. Pour ne plus recevoir d'e-mail de notre part, répondez « STOP ».</p>
</div></body></html>`;
  const text = `${name ? "Bonjour " + name : "Bonjour"},\n\nVous avez commandé chez FADE il y a environ ${weeks} semaines. Si votre flacon de Coloration Noir arrive au bout, vous pouvez en reprendre un ici :\n${link}\n\nLivraison offerte en France dès 60 €, retrait gratuit au salon d'Annemasse. Une question ? Répondez à cet e-mail.\n\nRappel unique. Pour ne plus recevoir d'e-mail de notre part, répondez STOP.`;
  return { subject: "Votre coloration FADE touche à sa fin ?", html, text };
}

async function send(env, email, name, days) {
  const m = mail(name, days);
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "FADE Barbers", email: env.FROM_EMAIL },
      replyTo: { email: env.FROM_EMAIL },
      to: [{ email, name: name || undefined }],
      subject: m.subject, htmlContent: m.html, textContent: m.text,
      tags: ["rappel-rachat"]
    })
  });
  return res.ok;
}
