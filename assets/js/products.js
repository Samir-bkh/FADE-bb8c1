/*
 * FADE — catalogue. C'est le seul fichier à modifier pour changer un produit ou un prix.
 * Les prix sont recalculés côté serveur à partir de ce fichier.
 */
(function (g) {
var M = "assets/img/m/";
g.FADE_CATEGORIES = [
  { id: "coffret", label: "Kits et packs" },
  { id: "accessoire", label: "Airbrush" },
  { id: "coloration", label: "Coloration" }
];

var USAGE_AIR = [
  "Chargez l'airbrush avant la première utilisation.",
  "Remplissez le flacon de coloration FADE et vissez-le sur l'appareil.",
  "Masquez le bord avec une carte ou un pochoir, puis pulvérisez à 5–10 cm par petites touches.",
  "Après usage, pulvérisez un peu d'eau claire pour nettoyer la buse."
];
var ALLERGIE = "Faites un test d'allergie 48 h avant chaque application. Évitez le contact avec les yeux et n'appliquez pas sur une peau lésée. Lisez l'étiquette avant usage.";

g.FADE_PRODUCTS = [
  {
    id: "kit-airbrush",
    poids: 600, // grammes, produit seul (pesé le 08/12) ; +100 g d\'emballage ajoutés une fois par colis
    name: "Kit Airbrush",
    category: "coffret",
    price: 94.99,
    soldOut: true, // rupture de stock (10/12/2026) : plus achetable, la page affiche « bientôt de retour »
    compareAt: 100.98, // airbrush 74,99 € + coloration 25,99 € achetés séparément
    ship: { livraison: 6.99, relais: 4.99 }, // colis plus lourd : domicile 6,99 €, point relais 4,99 €
    size: "Airbrush + coloration Noir 60 ml",
    image: M + "kit.webp",
    images: [M + "kit.webp", M + "apres.webp", M + "duo.webp", M + "geste-pochoir.webp"],
    video: "demo",
    badge: "5,99 € d'économie",
    promise: "Tout ce qu'il faut pour tracer vos contours et densifier votre barbe.",
    desc: "L'airbrush sans fil et la coloration noire utilisés sur nos clients au salon. Vous remplissez, vous masquez, vous pulvérisez.",
    benefits: ["Contours nets avec une simple carte en guise de pochoir", "Comble visuellement les zones clairsemées de la barbe", "Prêt à l'emploi : ni mélange, ni rinçage"],
    included: ["1 airbrush FADE sans fil, rechargeable en USB, avec son flacon", "1 coloration semi-permanente Noir 60 ml"],
    usage: USAGE_AIR,
    warning: ALLERGIE
  },
  {
    id: "airbrush",
    poids: 500, // grammes, produit seul (pesé le 08/12) ; +100 g d\'emballage ajoutés une fois par colis
    name: "Airbrush FADE",
    category: "accessoire",
    soldOut: true, // rupture de stock (10/12/2026) : plus achetable, la page affiche « bientôt de retour »
    price: 74.99, // depuis le 08/12/2026 (70 € avant) : pas de prix barré
    ship: { livraison: 6.99, relais: 4.99 },
    size: "Sans fil, livré avec son flacon",
    image: M + "airbrush.webp",
    images: [M + "airbrush.webp", M + "geste-pochoir.webp", M + "geste-fini.webp"],
    video: "demo",
    promise: "Un voile fin et régulier, sans compresseur ni câble.",
    desc: "Il pulvérise la coloration en brume fine pour densifier une barbe, renforcer un contour ou fondre un dégradé.",
    benefits: ["Sans fil et rechargeable en USB", "Vous construisez l'intensité par petites touches", "Se nettoie à l'eau claire"],
    included: ["1 airbrush FADE sans fil", "1 flacon à visser", "La coloration est vendue séparément ou dans le kit"],
    usage: USAGE_AIR
  },
  {
    id: "coloration-noir",
    poids: 100, // grammes, produit seul (pesé le 08/12) ; +100 g d\'emballage ajoutés une fois par colis
    name: "Coloration Noir 60 ml",
    category: "coloration",
    price: 25.99, // depuis le 09/12/2026 (26,99 € le 08/12, 24,99 € avant) : pas de prix barré, le plus bas des 30 derniers jours étant 24,99 €
    size: "Semi-permanente, 60 ml",
    image: M + "coloration.webp",
    images: [M + "coloration.webp", M + "apres.webp", M + "geste-fini.webp"],
    video: "test-serviette",
    promise: "Le noir profond du salon, avec un embout fin pour tracer ligne par ligne.",
    desc: "Coloration semi-permanente pour barbe et cheveux. À l'embout ou à l'airbrush, elle redessine un contour et densifie une barbe.",
    benefits: ["Déjà mélangée, prête à l'emploi", "Sans rinçage", "S'estompe au fil des lavages, en général en 2 à 3 semaines"],
    included: ["1 flacon de coloration semi-permanente Noir 60 ml avec embout"],
    usage: ["Travaillez sur une barbe propre et sèche.", "Appliquez directement à l'embout, ou à l'airbrush FADE.", "Pas besoin de rincer."],
    warning: ALLERGIE
  },
  {
    id: "pack-4-colorations",
    poids: 400, // grammes, produit seul (pesé le 08/12) ; +100 g d\'emballage ajoutés une fois par colis
    name: "Pack 4 colorations Noir",
    category: "coffret",
    price: 100,
    compareAt: 103.96, // 4 × 25,99 € achetés séparément
    ship: { livraison: 6.99, relais: 4.99 },
    size: "4 × 60 ml, soit 25 € le flacon",
    image: M + "pack.webp",
    images: [M + "pack.webp", M + "coloration.webp"],
    video: "test-brosse",
    badge: "3,96 € d'économie",
    pro: true,
    hidden: true, // masqué en attendant la décision (100 € < 4 × 25,99 €)
    promise: "Le format des barbiers : 25 € le flacon au lieu de 25,99 €.",
    desc: "Quatre flacons de coloration semi-permanente Noir, pour les salons ou pour ne jamais tomber à court.",
    benefits: ["25 € le flacon au lieu de 25,99 €", "Retrait gratuit au salon d'Annemasse", "Même formule prête à l'emploi"],
    included: ["4 flacons de coloration semi-permanente Noir 60 ml"],
    usage: ["Travaillez sur une barbe propre et sèche.", "Appliquez à l'embout ou à l'airbrush FADE.", "Pas besoin de rincer."],
    warning: ALLERGIE
  }
];
if (typeof module === "object" && module.exports) module.exports = { categories: g.FADE_CATEGORIES, products: g.FADE_PRODUCTS };
})(typeof window !== "undefined" ? window : globalThis);
