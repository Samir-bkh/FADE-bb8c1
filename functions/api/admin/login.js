// Cloudflare Pages Functions : /api/admin/login (page privée Commandes)
import { login } from "../../../lib/admin.mjs";
export const onRequestPost = ({ request, env }) => login(request, env);
