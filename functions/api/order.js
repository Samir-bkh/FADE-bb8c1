// Cloudflare Pages Functions : /api/order
import { order } from "../../lib/api.mjs";
export const onRequestGet = ({ request, env }) => order(request, env);
