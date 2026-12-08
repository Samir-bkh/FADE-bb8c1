// Cloudflare Pages Functions : /api/admin/orders (page privée Commandes)
import { orders } from "../../../lib/admin.mjs";
export const onRequestGet = ({ request, env }) => orders(request, env);
