// Cloudflare Pages Functions : /api/admin/points (points relais proches du client)
import { relayPoints } from "../../../lib/admin.mjs";
export const onRequestGet = ({ request, env }) => relayPoints(request, env);
