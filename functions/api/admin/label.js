// Cloudflare Pages Functions : /api/admin/label (création d'étiquette Sendcloud)
import { label } from "../../../lib/admin.mjs";
export const onRequestPost = ({ request, env }) => label(request, env);
