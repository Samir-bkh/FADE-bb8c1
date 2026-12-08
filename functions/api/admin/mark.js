// Cloudflare Pages Functions : /api/admin/mark (page privée Commandes)
import { mark } from "../../../lib/admin.mjs";
export const onRequestPost = ({ request, env }) => mark(request, env);
