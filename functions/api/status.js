// Cloudflare Pages Functions : /api/status
import { status } from "../../lib/api.mjs";
export const onRequestGet = ({ request, env }) => status(request, env);
