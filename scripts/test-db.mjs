import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
const db = new PGlite();
try {
  // Minimal Supabase auth contract, using real PostgreSQL roles, grants, triggers and RLS.
  await db.exec(`create role anon nologin; create role authenticated nologin;
    create schema auth; create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,public to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(
    await readFile("supabase/migrations/202611160001_initial.sql", "utf8"),
  );
  const results = await db.exec(
    await readFile("supabase/tests/security.sql", "utf8"),
  );
  for (const result of results)
    for (const row of result.rows ?? [])
      if (row.check_name) console.log(`PASS ${row.check_name}`);
  console.log(
    "Database migration, authorization, state transitions, and atomic replacement checks passed.",
  );
} finally {
  await db.close();
}
