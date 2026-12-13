import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { openDb } from "./db";

const path = process.env.DB_PATH ?? fileURLToPath(new URL("../../pipeline/out/padkosh.db", import.meta.url));
const port = Number(process.env.PORT ?? 8787);

serve({ fetch: createApp(openDb(path)).fetch, port }, () => console.log(`api on http://localhost:${port} (${path})`));
