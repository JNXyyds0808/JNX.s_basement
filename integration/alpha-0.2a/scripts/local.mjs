import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

export const project = fileURLToPath(new URL('../', import.meta.url));
export const appURL = 'http://127.0.0.1:55423';

export function credentials() {
  const { anonKey, serviceKey } = JSON.parse(
    readFileSync(new URL('../.local/backend.json', import.meta.url), 'utf8'),
  );
  if (!anonKey || !serviceKey) throw new Error('Initialize the isolated backend first.');
  return { anonKey, serviceKey };
}

export function runSQL(sql) {
  return execFileSync('docker', [
    'compose', '--env-file', '.local/backend.env', 'exec', '-T', 'db',
    'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres',
  ], { cwd: project, input: sql, encoding: 'utf8' });
}

export function fixtureAccounts() {
  return JSON.parse(readFileSync(new URL('../.local/accounts.json', import.meta.url), 'utf8'));
}

export function localClient(key) {
  return createClient(appURL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
