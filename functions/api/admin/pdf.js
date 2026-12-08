// Cloudflare Pages Functions : /api/admin/pdf (PDF de l'étiquette Sendcloud)
import { pdf } from "../../../lib/admin.mjs";
export const onRequestGet = ({ request, env }) => pdf(request, env);
