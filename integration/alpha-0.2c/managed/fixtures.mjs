import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { stagePublicConfig, verifyStage } from './target.mjs';

const target = stagePublicConfig();
const directory = new URL('../.local/', import.meta.url);
const dataFile = new URL('managed-fixtures.json', directory);
if (existsSync(dataFile)) throw new Error('A staging fixture file already exists. Reuse its accounts.');
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
await verifyStage(createClient(target.url, target.key, { auth }));
const secret = process.env.JNX_STAGE_SECRET_KEY;
if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(secret ?? '')) {
  throw new Error('Load the independent staging secret in JNX_STAGE_SECRET_KEY without printing it.');
}
const admin = createClient(target.url, secret, { auth }).auth.admin;
const suffix = randomBytes(4).toString('hex');
const principals = {};
for (const role of ['a', 'b', 'c']) {
  const username = `jfx-${role}-${suffix}`;
  const email = username + '@jnx.local';
  const password = randomBytes(24).toString('base64url');
  const { data, error } = await admin.createUser({ email, password, email_confirm: true });
  if (error || data?.user?.email !== email) {
    throw new Error('Staging Auth Admin failed to provision a synthetic account.');
  }
  principals[role] = { id: data.user.id, username, password };
}
mkdirSync(directory, { mode: 0o700, recursive: true });
writeFileSync(dataFile, JSON.stringify({
  ref: target.ref, principals,
}), { mode: 0o600, flag: 'wx' });
console.log('Provisioned three synthetic Auth accounts. Credentials stay in the local ignored directory.');
