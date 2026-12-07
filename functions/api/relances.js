// Cloudflare Pages Functions : /api/relances (appelée toutes les heures par le Worker fade-relances).
// Protégée par le code secret RELANCES_TOKEN : sans lui, la route répond 404 et n'envoie rien.
import { tick, check } from "../../lib/relances.mjs";

const same = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

export const onRequestPost = async ({ request, env }) => {
  const token = env.RELANCES_TOKEN || "";
  if (token.length < 32 || !same(request.headers.get("x-relances") || "", token)) return new Response("Not found", { status: 404 });
  try {
    // ?verif=1 : contrôle des clés et de l'expéditeur, aucun e-mail envoyé.
    const out = new URL(request.url).searchParams.get("verif") === "1" ? await check(env) : await tick(env, Date.now());
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: String((e && e.message) || e).slice(0, 200) }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
};
