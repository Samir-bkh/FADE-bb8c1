// Cloudflare Pages Functions : /api/admin/diag (vérification Sendcloud, n'achète rien)
import { diag } from "../../../lib/admin.mjs";
export const onRequestGet = ({ request, env }) => diag(request, env);
