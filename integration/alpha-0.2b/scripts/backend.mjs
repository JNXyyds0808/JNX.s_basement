import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { SignJWT } from 'jose';
import { project, runSQL } from './local.mjs';

const local = new URL('../.local/', import.meta.url);
const file = new URL('backend.json', local);
mkdirSync(local, { recursive: true, mode: 0o700 });

if (!existsSync(file)) {
  const secret = () => randomBytes(32).toString('hex');
  const jwtSecret = secret();
  const key = (role) => new SignJWT({ role, iss: 'supabase', ref: 'jnx-alpha-02b' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime('30 days')
    .sign(new TextEncoder().encode(jwtSecret));
  writeFileSync(file, JSON.stringify({
    dbPassword: secret(), authPassword: secret(), restPassword: secret(), jwtSecret,
    anonKey: await key('anon'), serviceKey: await key('service_role'),
  }), { mode: 0o600 });
}
const config = JSON.parse(readFileSync(file, 'utf8'));
for (const secret of [config.dbPassword, config.authPassword, config.restPassword, config.jwtSecret]) {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Malformed local environment file.');
}
writeFileSync(new URL('backend.env', local), [
  `JNX_ALPHA_DB_PASSWORD=${config.dbPassword}`,
  `JNX_ALPHA_AUTH_DB_PASSWORD=${config.authPassword}`,
  `JNX_ALPHA_REST_DB_PASSWORD=${config.restPassword}`,
  `JNX_ALPHA_JWT_SECRET=${config.jwtSecret}`,
].join('\n') + '\n', { mode: 0o600 });

function compose(...args) {
  execFileSync('docker', ['compose', '--env-file', '.local/backend.env', ...args], {
    cwd: project, stdio: 'inherit',
  });
}

async function waitFor(url, headers) {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      // Container is still coming up.
    }
    await setTimeout(1000);
  }
  throw new Error(`Local service did not start at ${url}.`);
}

compose('up', '-d', '--wait', 'db');
/* Initialize only the fixture DB. Persisted volumes keep their existing fixture state. */
const initialized = runSQL("select exists(select from pg_roles where rolname = 'authenticator');");
if (!initialized.split('\n').some((line) => line.trim() === 't')) {
  runSQL(`
    begin;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role authenticator noinherit login password '${config.restPassword}';
    grant anon, authenticated, service_role to authenticator;
    create role supabase_auth_admin noinherit login password '${config.authPassword}';
    create schema auth authorization supabase_auth_admin;
    grant usage on schema auth to anon, authenticated, service_role;
    commit;
  `);
}
runSQL('alter role supabase_auth_admin set search_path to auth, public;');
compose('up', '-d', 'auth');
await waitFor('http://127.0.0.1:55434/health');
// Match the Supabase project's Auth helper contract for PostgREST's JWT settings.
runSQL(`
  create or replace function auth.uid() returns uuid language sql stable set search_path = ''
    as $uid$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $uid$;
`);

const hasFixture = runSQL("select to_regclass('public.site_updates') is not null;");
if (!hasFixture.split('\n').some((line) => line.trim() === 't')) {
  runSQL(readFileSync(new URL('../supabase/migrations/20261224173827_fixture_legacy_contract.sql', import.meta.url), 'utf8'));
}
const hasFix = runSQL("select to_regprocedure('public.can_manage_site_updates()') is not null;");
if (!hasFix.split('\n').some((line) => line.trim() === 't')) {
  runSQL(readFileSync(new URL('../supabase/migrations/20261224173829_secure_site_updates.sql', import.meta.url), 'utf8'));
}
const hasProfile = runSQL("select to_regclass('public.jnx_fixture_avatars') is not null;");
if (!hasProfile.split('\n').some((line) => line.trim() === 't')) {
  runSQL(readFileSync(new URL('../supabase/migrations/20261224180500_fixture_profiles_and_avatars.sql', import.meta.url), 'utf8'));
}
compose('up', '-d', 'rest');
runSQL("notify pgrst, 'reload schema';");
await waitFor('http://127.0.0.1:55435/site_updates?limit=0', { Authorization: `Bearer ${config.anonKey}` });
console.log('Isolated Postgres, Supabase Auth and PostgREST are ready.');
