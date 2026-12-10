// Routes /api/* communes à Netlify et Cloudflare. Les prix sont TOUJOURS recalculés ici à partir
// du catalogue : le navigateur n'envoie que des identifiants et des quantités.
import catalog from "../assets/js/products.js";
import CFG from "../assets/js/config.js";
import { stripe, json } from "./stripe.mjs";

const cents = (n) => Math.round(n * 100);

export async function checkout(req, env) {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }

  // Panier : uniquement des produits existants, quantités 1..99, 30 lignes max.
  const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  const lines = [];
  for (const it of items) {
    const p = catalog.products.find((x) => x.id === it.id);
    const qty = Math.floor(Number(it.qty));
    if (!p || !(qty >= 1 && qty <= 99)) return json({ error: "Panier invalide, rechargez la page." }, 400);
    if (p.soldOut) return json({ error: p.name + " est en rupture de stock, il revient bientôt. Retirez-le du panier." }, 400);
    lines.push({ p, qty });
  }
  if (!lines.length) return json({ error: "Votre panier est vide." }, 400);

  const ship = CFG.shipping.find((s) => s.id === body.shipping) || CFG.shipping.find((s) => s.id === "livraison");
  const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const shipCost = CFG.shipPrice(ship, lines.map((l) => l.p), subtotal);

  const origin = (env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
  const orderNo = "FADE-" + Date.now().toString(36).toUpperCase();
  // Rappel si le paiement n'est pas terminé : uniquement si le client a coché la case dans le panier et donné son e-mail.
  const relance = typeof body.relance === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.relance.trim()) && body.relance.trim().length < 200 ? body.relance.trim() : "";

  // Stripe collecte e-mail, adresse et téléphone : le client ne saisit rien deux fois.
  const params = {
    mode: "payment",
    locale: "fr",
    success_url: `${origin}/merci?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/boutique?annule=1`,
    client_reference_id: orderNo,
    // Téléphone toujours demandé : Mondial Relay (domicile et relais) l'exige pour créer l'étiquette, et il sert à fixer le créneau de retrait.
    phone_number_collection: { enabled: true },
    billing_address_collection: "auto",
    // Champ « code promo » sur la page Stripe : les codes (ex. DBS10) se créent dans le tableau de bord Stripe.
    allow_promotion_codes: true,
    line_items: lines.map((l) => ({
      quantity: l.qty,
      price_data: {
        currency: "eur",
        unit_amount: cents(l.p.price),
        product_data: {
          name: l.p.name,
          description: l.p.size,
          images: origin.startsWith("https://") ? [`${origin}/${l.p.image}`] : undefined,
          metadata: { product_id: l.p.id }
        }
      }
    })),
    shipping_options: [{
      shipping_rate_data: {
        type: "fixed_amount",
        display_name: ship.label,
        fixed_amount: { amount: cents(shipCost), currency: "eur" }
      }
    }],
    metadata: { commande: orderNo, livraison: ship.id, ...(relance ? { relance: "oui", panier: lines.map((l) => `${l.p.id}:${l.qty}`).join(",").slice(0, 480) } : {}) },
    payment_intent_data: {
      description: `Commande ${orderNo}`,
      metadata: { commande: orderNo, livraison: ship.id, articles: lines.map((l) => `${l.qty} x ${l.p.name}`).join(", ").slice(0, 480) }
    },
    custom_text: {
      submit: { message: (ship.needsAddress ? "Expédition sous 48 h ouvrées après paiement." : "Nous vous contactons pour fixer le créneau de retrait au salon.") + " Nous pourrons vous envoyer par e-mail un rappel pour racheter votre coloration et nos nouveautés (désinscription possible à tout moment)." }
    }
  };
  if (ship.needsAddress) params.shipping_address_collection = { allowed_countries: ship.countries || CFG.countries || ["FR"] };
  // Point relais : le client peut indiquer son point relais ; sinon on choisit le plus proche de son adresse.
  if (ship.relay) params.custom_fields = [{ key: "point_relais", type: "text", optional: true, label: { type: "custom", custom: "Point relais souhaité (facultatif)" } }];
  // Avec rappel : e-mail pré-rempli sur la page Stripe, et page fermée au bout de 2 h si rien n'est payé.
  if (relance) { params.customer_email = relance; params.expires_at = Math.floor(Date.now() / 1000) + 2 * 3600; }

  try {
    const session = await stripe(env.STRIPE_SECRET_KEY, "POST", "checkout/sessions", params);
    return json({ url: session.url, id: session.id });
  } catch (e) {
    return json({ error: e.status === 503 ? "Le paiement en ligne n'est pas encore activé." : e.message, code: e.status }, e.status || 500);
  }
}

// GET /api/order?session_id=cs_... : vérifie côté serveur qu'une commande est bien payée.
export async function order(req, env) {
  const id = new URL(req.url).searchParams.get("session_id") || "";
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,}$/.test(id)) return json({ error: "Commande introuvable" }, 400);
  try {
    const s = await stripe(env.STRIPE_SECRET_KEY, "GET", `checkout/sessions/${id}`, { expand: ["line_items"] });
    const d = s.customer_details || {};
    return json({
      order: s.client_reference_id,
      paid: s.payment_status === "paid",
      status: s.payment_status,
      total: s.amount_total / 100,
      shipping: (s.shipping_cost && s.shipping_cost.amount_total / 100) || 0,
      name: d.name || "",
      email: d.email || "",
      delivery: (s.metadata && s.metadata.livraison) || "",
      items: ((s.line_items && s.line_items.data) || []).map((l) => ({ name: l.description, qty: l.quantity, total: l.amount_total / 100 }))
    });
  } catch (e) {
    return json({ error: "Impossible de vérifier la commande." }, e.status || 500);
  }
}

// GET /api/status : indique au site si le paiement en ligne est actif.
export function status(req, env) {
  const key = env.STRIPE_SECRET_KEY || "";
  return json({ payments: Boolean(key), mode: /^(sk|rk)_live/.test(key) ? "live" : key ? "test" : "off" });
}
