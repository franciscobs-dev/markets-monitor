// Applies supabase/migrations/*.sql and supabase/seed.sql to a hosted Supabase
// database, for machines without Docker. Run once on an empty project:
//
//   node --env-file=.env.local scripts/apply-cloud-db.mjs
//
// Needs SUPABASE_DB_URL in .env.local (Project Settings > Database >
// Connection string > Session pooler). Everything runs in one transaction.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("Falta SUPABASE_DB_URL em .env.local.");
  process.exit(1);
}

const dir = join(import.meta.dirname, "..", "supabase");
const files = readdirSync(join(dir, "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => join("migrations", f));
files.push("seed.sql");

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  const { rows } = await client.query("select to_regclass('public.instruments') as t");
  if (rows[0].t) {
    console.error("O esquema já existe nesta base de dados (public.instruments). Nada foi alterado.");
    process.exit(1);
  }
  await client.query("begin");
  for (const f of files) {
    console.log("a aplicar", f);
    await client.query(readFileSync(join(dir, f), "utf8"));
  }
  await client.query("commit");
  const { rows: n } = await client.query("select count(*)::int as n from public.instruments");
  console.log(`Feito. ${n[0].n} ativos no catálogo.`);
} catch (err) {
  await client.query("rollback").catch(() => {});
  console.error("Falhou, nada foi aplicado:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
