import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { credentials, localClient, runSQL } from './local.mjs';

const { serviceKey } = credentials();
const authAdmin = localClient(serviceKey).auth.admin;
const accounts = {};
// New fixture accounts on every run. Tests only use the private credentials file.
const suffix = randomBytes(4).toString('hex');
for (const role of ['member', 'admin']) {
  const username = `fx-${role}-${suffix}`;
  const password = randomBytes(24).toString('base64url');
  const { data, error } = await authAdmin.createUser({
    email: `${username}@jnx.local`, password, email_confirm: true, user_metadata: { username },
  });
  if (error) throw new Error(`Synthetic account creation failed (${error.code ?? error.status}).`);
  const id = data.user.id;
  const displayName = role === 'member' ? '合成成员' : '合成管理员';
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid synthetic user ID.');
  runSQL(`insert into public.profiles (id, username, display_name)
    values ('${id}', '${username}', '${displayName}');`);
  if (role === 'admin') {
    runSQL(`insert into jnx_security.announcement_admins (user_id) values ('${id}');`);
  }
  accounts[role] = { username, password, id, displayName };
}
const dir = new URL('../.local/', import.meta.url);
mkdirSync(dir, { mode: 0o700, recursive: true });
writeFileSync(new URL('accounts.json', dir), JSON.stringify(accounts), { mode: 0o600 });
console.log('Created two synthetic accounts and seeded their profile and announcement permissions.');
