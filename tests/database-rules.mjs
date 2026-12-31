// Runs the database files and their own two-family tests on a throwaway in-memory database. Made-up families only; nothing connects to Supabase.
// This checks the rules as written in this repository. It does not show what the live database is running.
import { PGlite } from '@electric-sql/pglite'; import { readFileSync } from 'node:fs';
const shim = `create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, is_anonymous boolean default false, created_at timestamptz default now(), last_sign_in_at timestamptz);
create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, created_at timestamptz, updated_at timestamptz, not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role; grant execute on all functions in schema auth to anon, authenticated, service_role;`;
const steps = ['registry-foundation', 'registry-api', 'admin-portal-api', 'certificates-api', 'progress-sync', 'checks-sync', 'quiz-and-device-links', 'privacy-v3', 'privacy-v4'];
const db = new PGlite(); await db.exec(shim); const results = []; const run = async f => db.exec(readFileSync(`supabase/${f}.sql`, 'utf8'));
for (const s of steps) { let applied = true, passed = null, error; try { await run(s); } catch (e) { applied = false; error = e.message; await db.exec('rollback').catch(() => {}); }
  if (applied) { try { await run(`${s === 'registry-api' ? s : s.replace('-api', '')}-test`); passed = true; } catch (e) { passed = false; error = e.message; await db.exec('rollback').catch(() => {}); } }
  results.push({ file: s, applied, passed }); console.log(`${applied && passed ? 'ok' : 'NOT OK'} ${s}: applied ${applied}, two-family test ${passed}${error ? ` (${error})` : ''}`); }
console.log(`${results.filter(r => r.passed).length} of ${results.length} database tests passed on a throwaway copy`); process.exitCode = results.every(r => r.passed) ? 0 : 1;
