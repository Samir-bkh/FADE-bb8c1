// Aperçu local : sert dist/ et exécute les vraies fonctions. Sans clé Stripe, l'appel à Stripe est simulé.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 8890);
execFileSync(process.execPath, [path.join(ROOT, "scripts/build.js")], { stdio: "inherit" });
if (!process.env.STRIPE_SECRET_KEY) {
  process.env.STRIPE_SECRET_KEY = "simulation";
  let last = null;
  const now = Math.floor(Date.now() / 1000);
  const fake = (id, h, name, mode, addr, items, phone) => ({ id: "cs_test_" + id.padEnd(12, "0"), created: now - h * 3600, client_reference_id: "FADE-" + id.toUpperCase(), payment_status: "paid", status: "complete",
    metadata: { livraison: mode }, customer_details: { name, email: id + "@exemple.fr", phone }, shipping_details: addr ? { name, address: addr } : null,
    amount_total: items.reduce((s, [, q, p]) => s + q * p, 0) + (mode === "retrait" ? 0 : mode === "europe" ? 1500 : 590), shipping_cost: { amount_total: mode === "retrait" ? 0 : mode === "europe" ? 1500 : 590 },
    line_items: { data: items.map(([d, q, p]) => ({ description: d, quantity: q, amount_total: q * p })) } });
  const FAKE = [
    fake("ali", 2, "Ali Benali", "livraison", { line1: "12 rue des Lilas", line2: "Bât. B", postal_code: "69003", city: "Lyon", country: "FR" }, [["Coloration Noir 60 ml", 2, 2499]], "+33 6 12 34 56 78"),
    fake("karim", 20, "Karim Dupont", "livraison", { line1: "5 avenue Jean Jaurès", postal_code: "75019", city: "Paris", country: "FR" }, [["Kit Airbrush", 1, 8900]], ""), // sans téléphone : pour essayer la saisie à la main
    fake("lucas", 30, "Lucas Peeters", "europe", { line1: "Rue Neuve 45", postal_code: "1000", city: "Bruxelles", country: "BE" }, [["Kit Airbrush", 1, 8900], ["Coloration Noir 60 ml", 1, 2499]], "+32 470 00 00 00"),
    fake("yanis", 5, "Yanis Haddad", "retrait", null, [["Coloration Noir 60 ml", 1, 2699]], "+33 6 98 76 54 32"),
    fake("sofiane", 9, "Sofiane Meziane", "relais", { line1: "8 rue Victor Hugo", postal_code: "74100", city: "Annemasse", country: "FR" }, [["Coloration Noir 60 ml", 1, 2699]], "+33 6 11 22 33 44"),
    fake("mehdi", 200, "Mehdi Laurent", "livraison", { line1: "3 place Bellecour", postal_code: "69002", city: "Lyon", country: "FR" }, [["Airbrush FADE", 1, 7499]], "+33 6 55 44 33 22"),
    fake("nassim", 400, "Nassim Roux", "relais", { line1: "10 rue de la Paix", postal_code: "13001", city: "Marseille", country: "FR" }, [["Coloration Noir 60 ml", 2, 2699]], "+33 6 22 33 44 55")
  ];
  globalThis.FADE_FAKE = FAKE;
  // Faux Sendcloud : offres, points relais, étiquette (PDF d'exemple), suivi. Rien n'est acheté.
  const PDF = ["%PDF-1.4", "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 283 425]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj 4 0 obj<</Length 60>>stream",
    "BT /F1 18 Tf 30 380 Td (ETIQUETTE DE TEST) Tj ET", "endstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj", "trailer<</Root 1 0 R>>", "%%EOF"].join(String.fromCharCode(10));
  const ESSAIS = new Set();
  const fakeSendcloud = (url, init) => {
    const body = init.body ? JSON.parse(init.body) : {};
    console.log("Sendcloud simulé :", init.method || "GET", url.replace(/^.*api\/v3\//, ""));
    const ok = (d, st = 200) => new Response(JSON.stringify(d), { status: st, headers: { "Content-Type": "application/json" } });
    if (url.includes("shipping-options")) return ok({ data: body.functionalities && body.functionalities.last_mile === "service_point"
      ? [{ code: "mondial_relay:relay", name: "Mondial Relay Point Relais", carrier: { code: "mondial_relay" }, contract: { id: 1 }, quotes: [{ price: { total: { value: "3.34", currency: "EUR" } } }] }]
      : [{ code: "mondial_relay:home_domestic", name: "Mondial Relay Home Domestic", carrier: { code: "mondial_relay" }, contract: { id: 2 }, quotes: [{ price: { total: { value: "5.17", currency: "EUR" } } }] },
        { code: "test_carrier:national", name: "Test Carrier National Shipping Method", carrier: { code: "test_carrier" }, contract: { id: 3 }, quotes: [] }] });
    if (url.includes("service-points")) return ok({ data: { results: [
      { id: 101, name: "Tabac Le Central", address: { street: "rue du Parc", house_number: "4", postal_code: "74100", city: "Annemasse" }, general_shop_type: "servicepoint", distance: 450 },
      { id: 102, name: "Locker Aldi", address: { street: "rue des Buchillons", house_number: "4", postal_code: "74100", city: "Annemasse" }, general_shop_type: "locker", distance: 1200 },
      { id: 103, name: "Frankos Pro", address: { street: "rue de l'Industrie", house_number: "2", postal_code: "74100", city: "Annemasse" }, general_shop_type: "servicepoint", distance: 2100 }] } });
    if (url.includes("shipments/announce")) { if (!(body.to_address && body.to_address.phone_number) && body.order_number !== "ESSAI-FADE") return ok({ errors: [{ detail: "Un numéro de téléphone est requis pour la livraison à domicile." }] }, 400); if (String(body.external_reference_id || "").length > 64) return ok({ errors: [{ detail: "Ensure this value has at most 64 characters (external_reference)." }] }, 400); const pid = 900000 + Math.floor(Math.random() * 1000); if (body.order_number === "ESSAI-FADE") ESSAIS.add(String(pid)); return ok({ data: { id: "sh-1", parcels: [{ id: pid, status: { code: "READY_TO_SEND" }, tracking_number: body.to_service_point ? "12345678" : "6A99887766554", tracking_url: "https://tracking.eu-central-1-0.sendcloud.sc/forward?carrier=test&code=TEST" }], errors: [] } }, 201); }
    if (url.includes("/documents/label")) return new Response(PDF, { headers: { "Content-Type": "application/pdf" } });
    if (url.includes("parcels/tracking/")) return ok({ events: [] });
    if (/api\/v2\/parcels\/\d+\/cancel/.test(url)) return ok({ status: "cancelled", message: "Parcel has been cancelled" });
    if (/api\/v2\/parcels\/\d+$/.test(url)) return ok({ parcel: { id: 1, order_number: ESSAIS.has(url.split("/").pop()) ? "ESSAI-FADE" : "FADE-123" } });
    return ok({ errors: [{ detail: "simulation : adresse inconnue" }] }, 404);
  };
  FAKE[4].custom_fields = [{ key: "point_relais", text: { value: "Tabac Le Central, rue du Parc, Annemasse" } }];
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.includes("panel.sendcloud.sc")) return fakeSendcloud(url, init);
    if (url.includes("api.brevo.com")) { console.log("E-mail simulé :", JSON.parse(init.body).subject, "→", JSON.parse(init.body).to[0].email); return new Response("{}", { status: 201 }); }
    if (url.includes("checkout/sessions?") && !init.method?.startsWith("P")) return new Response(JSON.stringify({ data: FAKE, has_more: false }));
    const one = FAKE.find((s) => url.includes(s.id));
    if (one) return new Response(JSON.stringify(one));
    if (init.method === "POST") {
      last = new URLSearchParams(init.body);
      console.log("Stripe simulé :", Object.fromEntries(last));
      return new Response(JSON.stringify({ id: "cs_test_simulation01", url: last.get("success_url").replace("{CHECKOUT_SESSION_ID}", "cs_test_simulation01") }));
    }
    const items = []; for (let i = 0; last && last.get(`line_items[${i}][quantity]`); i++) items.push({ description: last.get(`line_items[${i}][price_data][product_data][name]`), quantity: +last.get(`line_items[${i}][quantity]`), amount_total: +last.get(`line_items[${i}][quantity]`) * +last.get(`line_items[${i}][price_data][unit_amount]`) });
    const sc = +(last?.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") || 0);
    return new Response(JSON.stringify({ client_reference_id: last?.get("client_reference_id"), payment_status: "paid", amount_total: items.reduce((s, i) => s + i.amount_total, sc), shipping_cost: { amount_total: sc }, metadata: { livraison: last?.get("metadata[livraison]") }, customer_details: {}, line_items: { data: items } }));
  };
}
const api = {};
const routes = await import("../lib/api.mjs");
for (const n of ["checkout", "order", "status"]) api[`/api/${n}`] = (req) => routes[n](req, { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY });
// Page Commandes : code d'aperçu « apercu-fade », stockage en mémoire (remis à zéro à chaque lancement).
const admin = await import("../lib/admin.mjs");
const F = globalThis.FADE_FAKE || [];
const mem = new Map(F.length ? [["o:" + F[5].id, { etat: "envoye", suivi: "6A12345678901", le: F[5].created + 30 * 3600, mail: true }], ["o:" + F[6].id, { etat: "envoye", suivi: "12345678", le: F[6].created + 20 * 3600, mail: true }]] : []);
const KV = { async list({ prefix }) { return { keys: [...mem].filter(([k]) => k.startsWith(prefix)).map(([name, metadata]) => ({ name, metadata })), list_complete: true }; },
  async getWithMetadata(k) { return { value: mem.has(k) ? "" : null, metadata: mem.get(k) || null }; }, async put(k, v, o) { mem.set(k, (o && o.metadata) || {}); } };
const adminEnv = { SENDCLOUD_PUBLIC_KEY: F.length ? "simulation" : "", SENDCLOUD_SECRET_KEY: F.length ? "simulation" : "", STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY, ADMIN_CODE: process.env.ADMIN_CODE || "apercu-fade", COMMANDES: KV, BREVO_API_KEY: process.env.STRIPE_SECRET_KEY === "simulation" ? "simulation" : "" };
for (const [n, f] of [["login", "login"], ["orders", "orders"], ["mark", "mark"], ["label", "label"], ["pdf", "pdf"], ["points", "relayPoints"], ["diag", "diag"], ["essai", "essai"]]) api[`/api/admin/${n}`] = (req) => admin[f](req, adminEnv);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".xml": "text/xml", ".txt": "text/plain" };
const csp = (fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8").match(/Content-Security-Policy = "(.*)"/) || [])[1].replace("; upgrade-insecure-requests", "");
http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || "localhost:" + PORT}`);
  if (api[u.pathname]) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await api[u.pathname](new Request(u, { method: req.method, headers: { "Content-Type": "application/json", cookie: req.headers.cookie || "" }, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
    const out = { "Content-Type": r.headers.get("content-type") || "application/json" }; if (r.headers.get("set-cookie")) out["Set-Cookie"] = r.headers.get("set-cookie");
    res.writeHead(r.status, out); return res.end(Buffer.from(await r.arrayBuffer()));
  }
  if (req.method === "POST") { const chunks = []; for await (const c of req) chunks.push(c); console.log("Formulaire simulé :", Buffer.concat(chunks).toString()); res.writeHead(200); return res.end("ok"); }
  let f = path.normalize(path.join(ROOT, "dist", decodeURIComponent(u.pathname)));
  if (!f.startsWith(path.join(ROOT, "dist"))) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f += ".html";
  let code = 200; if (!fs.existsSync(f)) { f = path.join(ROOT, "dist/404.html"); code = 404; }
  const size = fs.statSync(f).size, h = { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Content-Security-Policy": csp, "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
  if (m) { const a = +m[1], b = m[2] ? +m[2] : size - 1; res.writeHead(206, { ...h, "Content-Range": `bytes ${a}-${b}/${size}`, "Content-Length": b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(res); }
  res.writeHead(code, { ...h, "Content-Length": size }); fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
