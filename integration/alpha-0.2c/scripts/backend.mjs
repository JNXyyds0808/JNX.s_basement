import { readFileSync } from 'node:fs';
import { credentials, runSQL } from './local.mjs';

credentials();
const installed = runSQL("select to_regprocedure('public.jnx_chat_history(uuid,timestamptz,bigint)') is not null;");
if (!installed.split('\n').some((line) => line.trim() === 't')) {
  const migration = new URL('../supabase/migrations/20261224182500_fixture_chat.sql', import.meta.url);
  runSQL(readFileSync(migration, 'utf8'));
}
console.log('Alpha 0.2c chat schema is ready in the loopback fixture database.');
