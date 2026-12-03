import { checkout } from "../../lib/api.mjs";
export default (req) => checkout(req, { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY, SITE_URL: process.env.URL });
export const config = { path: "/api/checkout" };
