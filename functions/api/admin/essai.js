// Cloudflare Pages Functions : /api/admin/essai (étiquette d'essai gratuite, transporteur de test Sendcloud)
import { essai } from "../../../lib/admin.mjs";
export const onRequestPost = ({ request, env }) => essai(request, env);
