import { order } from "../../lib/api.mjs";
export default (req) => order(req, { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY, SITE_URL: process.env.URL });
export const config = { path: "/api/order" };
