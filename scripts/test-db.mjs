import { config } from "dotenv";
import { createClient } from "@libsql/client";
config({ path: ".env.local" });

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
const r = await db.execute("select 'Conectado a Turso' as estado");
console.log(r.rows[0].estado);
