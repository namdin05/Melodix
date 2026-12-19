import { createApp } from "../apps/api/src/app.js";

// Vercel turns this Express application into a single Node.js Function.
// Do not call listen() here: the platform owns the HTTP server lifecycle.
export default createApp();
