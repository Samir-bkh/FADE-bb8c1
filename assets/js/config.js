/*
 * FADE — configuration de la boutique.
 * Modifiez ce fichier pour brancher vos vrais canaux de commande.
 * Aucun autre fichier n'a besoin d'être touché.
 */
(function (g) {
g.FADE_CONFIG = {
  brand: "FADE",
  // Adresse publique du site (sans "/" final). Sur Cloudflare, la variable SITE_URL la remplace.
  siteUrl: "https://fade-barbers.fr",

  // Paiement en ligne sécurisé par Stripe (carte, Apple Pay, Google Pay).
  // Nécessite la variable STRIPE_SECRET_KEY sur l'hébergeur (voir README).
  onlinePayment: true,
  tagline: "Barbers",
  owner: "jesuispassechezsouf",

  // Canaux de réception des commandes ----------------------------------
  // Instagram : utilisé par défaut (fonctionne sans autre réglage).
  instagram: "jesuispassechezsouf",
  // E-mail de réception, ex. "commandes@fade-barbers.fr". Vide = masqué.
  email: "jesuispassechezsouf@gmail.com",

  // Statistiques de visite (Umami Cloud, gratuit, sans cookie) ----------
  // Créer un compte sur https://cloud.umami.is, ajouter le site, puis coller ici
  // le "Website ID" (ex. "a1b2c3d4-...."). Vide = statistiques désactivées.
  umamiWebsiteId: "e9e9e044-a677-4ae9-b4c5-573c974ef192",

  // Téléphone et salon
  phone: "07 60 33 55 10",
  salon: {
    name: "Je suis passé chez Souf",
    street: "1 allée François Truffaut",
    city: "74100 Annemasse",
    maps: "https://www.google.com/maps/search/?api=1&query=1+all%C3%A9e+Fran%C3%A7ois+Truffaut+74100+Annemasse",
    planity: "https://www.planity.com/je-suis-passe-chez-souf-74100-annemasse",
    // Note relevée sur Planity le 1er décembre 2026 : avis sur le SALON, à mettre à jour de temps en temps.
    rating: "4,9",
    reviews: 448
  },

  // Livraison -----------------------------------------------------------
  currency: "EUR",
  freeShippingFrom: 115, // livraison offerte dès ce montant (€). 0 = désactivé.
  countries: ["FR", "MC"], // pays de la livraison France (Monaco = tarif France à La Poste)
  // free: true = offerte dès freeShippingFrom (France seulement). countries : pays acceptés par Stripe pour ce mode.
  shipping: [
    { id: "livraison", label: "Livraison en France", desc: "Colissimo suivi, 2 à 4 jours ouvrés", price: 4.99, needsAddress: true, free: true, countries: ["FR", "MC"] },
    { id: "relais", label: "Point relais en France", desc: "Mondial Relay, 3 à 5 jours ouvrés", price: 4.9, needsAddress: true, relay: true, free: true, countries: ["FR"] },
    { id: "retrait", label: "Retrait au salon", desc: "Annemasse, gratuit", price: 0, needsAddress: false },
    { id: "europe", label: "Livraison hors France (Europe)", desc: "À domicile, 3 à 8 jours. Hors UE : taxes possibles", price: 15, needsAddress: true,
      countries: ["AD", "AL", "AT", "BA", "BE", "BG", "CH", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "GB", "GI", "GR", "HR", "HU", "IE", "IS", "IT", "LI", "LT", "LU", "LV", "MD", "ME", "MK", "MT", "NL", "NO", "PL", "PT", "RO", "RS", "SE", "SI", "SK", "SM", "VA"] }
  ],

  // Mentions légales ----------------------------------------------------
  legal: {
    company: "JE SUIS PASSE CHEZ SOUF",
    status: "SAS",
    siret: "899 751 150 00025",
    address: "1 allée François Truffaut, 74100 Annemasse, France",
    publisher: "Sofiane Boukhdimi",
    host: "Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA — www.cloudflare.com",
    // À COMPLÉTER : nom, adresse et site du médiateur de la consommation.
    mediator: "",
    // À COMPLÉTER : composition INCI de la coloration (recopier l'étiquette).
    inci: ""
  }
};
// Prix d'un mode de livraison pour un panier : le produit le plus lourd fixe le prix (products[].ship[mode]),
// offert dès freeShippingFrom pour les modes « free ». Utilisé par le panier, le serveur (Stripe) et le build.
g.FADE_CONFIG.shipPrice = function (s, prods, sub) {
  var price = s.price;
  (prods || []).forEach(function (p) { if (p && p.ship && p.ship[s.id] > price) price = p.ship[s.id]; });
  return s.free && price > 0 && g.FADE_CONFIG.freeShippingFrom && sub >= g.FADE_CONFIG.freeShippingFrom ? 0 : price;
};
if (typeof module === "object" && module.exports) module.exports = g.FADE_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
