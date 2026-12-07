// Worker Cloudflare « fade-relances » : simple réveil. Toutes les heures (cron 0 * * * *), il demande au site
// de faire les envois (route /api/relances, voir lib/relances.mjs). Secret RELANCES_TOKEN identique à celui du site.
const URL_RELANCES = "https://fade-barbers.fr/api/relances";

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(fetch(URL_RELANCES, { method: "POST", headers: { "x-relances": env.RELANCES_TOKEN || "" } })
      .then(async (r) => console.log("relances", r.status, (await r.text()).slice(0, 300))));
  },
  async fetch() {
    return new Response("FADE relances : réveil du site toutes les heures.", { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
};
