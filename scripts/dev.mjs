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
    fake("karim", 20, "Karim Dupont", "livraison", { line1: "5 avenue Jean Jaurès", postal_code: "75019", city: "Paris", country: "FR" }, [["Kit Airbrush", 1, 8900]], "+33 7 00 00 00 00"),
    fake("lucas", 30, "Lucas Peeters", "europe", { line1: "Rue Neuve 45", postal_code: "1000", city: "Bruxelles", country: "BE" }, [["Kit Airbrush", 1, 8900], ["Coloration Noir 60 ml", 1, 2499]], "+32 470 00 00 00"),
    fake("yanis", 5, "Yanis Haddad", "retrait", null, [["Coloration Noir 60 ml", 1, 2699]], "+33 6 98 76 54 32"),
    fake("sofiane", 9, "Sofiane Meziane", "relais", { line1: "8 rue Victor Hugo", postal_code: "74100", city: "Annemasse", country: "FR" }, [["Coloration Noir 60 ml", 1, 2699]], "+33 6 11 22 33 44"),
    fake("mehdi", 200, "Mehdi Laurent", "livraison", { line1: "3 place Bellecour", postal_code: "69002", city: "Lyon", country: "FR" }, [["Airbrush FADE", 1, 7499]], "+33 6 55 44 33 22"),
    fake("nassim", 400, "Nassim Roux", "relais", { line1: "10 rue de la Paix", postal_code: "13001", city: "Marseille", country: "FR" }, [["Coloration Noir 60 ml", 2, 2699]], "+33 6 22 33 44 55")
  ];
  globalThis.FADE_FAKE = FAKE;
  FAKE[4].custom_fields = [{ key: "point_relais", text: { value: "Tabac Le Central, rue du Parc, Annemasse" } }];
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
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
const adminEnv = { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY, ADMIN_CODE: process.env.ADMIN_CODE || "apercu-fade", COMMANDES: KV, BREVO_API_KEY: process.env.STRIPE_SECRET_KEY === "simulation" ? "simulation" : "" };
for (const n of ["login", "orders", "mark"]) api[`/api/admin/${n}`] = (req) => admin[n](req, adminEnv);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".xml": "text/xml", ".txt": "text/plain" };
const csp = (fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8").match(/Content-Security-Policy = "(.*)"/) || [])[1].replace("; upgrade-insecure-requests", "");
http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || "localhost:" + PORT}`);
  if (api[u.pathname]) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await api[u.pathname](new Request(u, { method: req.method, headers: { "Content-Type": "application/json", cookie: req.headers.cookie || "" }, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
    const out = { "Content-Type": "application/json" }; if (r.headers.get("set-cookie")) out["Set-Cookie"] = r.headers.get("set-cookie");
    res.writeHead(r.status, out); return res.end(await r.text());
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
