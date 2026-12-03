// Cloudflare Pages Functions : /api/checkout
import { checkout } from "../../lib/api.mjs";
export const onRequestPost = ({ request, env }) => checkout(request, env);
