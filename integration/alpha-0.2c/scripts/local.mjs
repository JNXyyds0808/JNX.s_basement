import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

export const project = fileURLToPath(new URL('../', import.meta.url));
export const appURL = 'http://127.0.0.1:55443';
export const avatarOrigin = 'http://127.0.0.1:55433';
export const backendProject = resolve(project, process.env.JNX_ALPHA_FIXTURE ?? '../../../JNX-Alpha-0.2b/integration/alpha-0.2b');

export function credentials() {
  const { anonKey, serviceKey } = JSON.parse(
    readFileSync(resolve(backendProject, '.local/backend.json'), 'utf8'),
  );
  if (!anonKey || !serviceKey) throw new Error('Initialize the isolated backend first.');
  return { anonKey, serviceKey };
}

export function runSQL(sql) {
  return execFileSync('docker', [
    'compose', '--env-file', '.local/backend.env', 'exec', '-T', 'db',
    'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres',
  ], { cwd: backendProject, input: sql, encoding: 'utf8' });
}

export function fixtureAccounts() {
  return JSON.parse(readFileSync(new URL('../.local/accounts.json', import.meta.url), 'utf8'));
}

export function localClient(key) {
  return createClient(appURL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
