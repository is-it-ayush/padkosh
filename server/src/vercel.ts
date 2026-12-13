// Entry for the Vercel function. The database file sits next to the bundle.
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app";
import { openDb } from "./db";

const db = openDb(new URL("./padkosh.db", import.meta.url).pathname);

export default getRequestListener(createApp(db).fetch);
