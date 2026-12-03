import { status } from "../../lib/api.mjs";
export default (req) => status(req, { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY, SITE_URL: process.env.URL });
export const config = { path: "/api/status" };
