// Apply migrations/*.sql in order. Usage: DATABASE_URL=postgres://... node scripts/migrate.mjs
import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) { console.error("Set DATABASE_URL (Neon: use the direct, non-pooled connection string)"); process.exit(1); }
const sql = postgres(url, { max: 1 });
await sql`create table if not exists schema_migrations (name text primary key, at timestamptz default now())`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
const dir = new URL("../migrations/", import.meta.url);
for (const f of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(f)) continue;
  console.log("applying", f);
  await sql.begin(async (tx) => {
    await tx.unsafe(await readFile(new URL(f, dir), "utf8"));
    await tx`insert into schema_migrations (name) values (${f})`;
  });
}
console.log("migrations up to date");
await sql.end();
