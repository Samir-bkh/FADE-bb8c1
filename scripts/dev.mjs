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
  globalThis.fetch = async (url, init) => {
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
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".xml": "text/xml", ".txt": "text/plain" };
const csp = (fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8").match(/Content-Security-Policy = "(.*)"/) || [])[1].replace("; upgrade-insecure-requests", "");
http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host || "localhost:" + PORT}`);
  if (api[u.pathname]) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await api[u.pathname](new Request(u, { method: req.method, headers: { "Content-Type": "application/json" }, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
    res.writeHead(r.status, { "Content-Type": "application/json" }); return res.end(await r.text());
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
