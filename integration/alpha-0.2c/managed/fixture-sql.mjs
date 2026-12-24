import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { runSQL } from '../scripts/local.mjs';
import { marker, stageTarget } from './target.mjs';

const stage = stageTarget();
const local = new URL('../.local/', import.meta.url);
const dataFile = new URL('managed-fixtures.json', local);
if (existsSync(dataFile)) throw new Error('A staging fixture file already exists. Reuse its accounts.');
mkdirSync(local, { recursive: true, mode: 0o700 });

const suffix = randomBytes(4).toString('hex');
const principals = Object.fromEntries(['a', 'b', 'c'].map((role) => [role, {
  id: randomUUID(), username: `jfx-${role}-${suffix}`, password: randomBytes(24).toString('base64url'),
}]));
// Hash only newly generated fixture passwords in the loopback database. The schema transaction is rolled back.
const hashes = runSQL(`
  begin;
  create extension if not exists pgcrypto;
  set local search_path=public,extensions;
  ${Object.values(principals).map(({ password }) => `select crypt('${password}',gen_salt('bf'));`).join('\n')}
  rollback;
`).match(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g);
if (hashes?.length !== 3) throw new Error('Loopback fixture hashing failed.');

const sql = [`begin;
do $$ begin
  if public.jnx_alpha_stage_target() <> '${marker}' or
    not exists(select from jnx_security.stage_identity where api_origin='${stage.url}') then
    raise exception 'Wrong staging target';
  end if;
end $$;`];
for (const [i, record] of Object.values(principals).entries()) {
  const { id, username } = record;
  const email = username + '@jnx.local';
  sql.push(`insert into jnx_security.stage_fixture_invites(user_id,login) values ('${id}','${email}');
insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values ('00000000-0000-0000-0000-000000000000','${id}','authenticated','authenticated','${email}','${hashes[i]}',now(),
  '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
insert into auth.identities(provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values ('${id}','${id}',jsonb_build_object('sub','${id}','email','${email}','email_verified',true),'email',now(),now(),now());`);
}
sql.push('commit;');
writeFileSync(dataFile, JSON.stringify({ ref: stage.ref, principals }), { mode: 0o600, flag: 'wx' });
writeFileSync(new URL('managed-fixtures.sql', local), sql.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
console.log('Prepared approved staging-only Auth fixture SQL and local test passwords without writing to staging.');
