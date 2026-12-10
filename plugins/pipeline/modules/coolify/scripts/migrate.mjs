// pipeline-kit coolify module: plain-Postgres migrator that runs at container start (needs the `pg` package).
// Migrations are expand-only: the old container keeps serving until the new one is healthy, and PR previews
// apply theirs to the shared dev database.
// Applies $MIGRATIONS_DIR/*.sql (default db/migrations) in order, each in its own transaction,
// and records it in schema_migrations. Plain JS so it runs in the
// production container with no build step: node scripts/migrate.mjs
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "..", process.env.MIGRATIONS_DIR || "db/migrations");

export async function migrate(connectionString, log = console.log) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    // One migrator at a time (two containers starting together).
    await client.query("select pg_advisory_lock(7240001)");
    await client.query(`create table if not exists schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`);
    const done = new Set(
      (await client.query("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await readFile(path.join(dir, file), "utf8");
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
        log(`migrate: applied ${file}`);
      } catch (err) {
        await client.query("rollback");
        throw new Error(`migrate: ${file} failed: ${err.message}`);
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7240001)").catch(() => {});
    await client.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("migrate: DATABASE_URL is not set");
    process.exit(1);
  }
  migrate(url).then(
    () => console.log("migrate: up to date"),
    (err) => {
      console.error(err.message);
      process.exit(1);
    },
  );
}
