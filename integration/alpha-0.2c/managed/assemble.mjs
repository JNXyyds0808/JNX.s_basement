import { readFileSync } from 'node:fs';
import { stageTarget } from './target.mjs';

const { url } = stageTarget();
const files = [
  '../supabase/migrations/20261224173827_fixture_legacy_contract.sql',
  '../supabase/migrations/20261224173829_secure_site_updates.sql',
  './profile-storage.sql',
  '../supabase/migrations/20261224182500_fixture_chat.sql',
  './realtime.sql',
];

export function stageMigration() {
  const contents = files.map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^begin;\s*$/gim, '').replace(/^commit;\s*$/gim, '')
    .replaceAll('__JNX_STAGE_ORIGIN__', url));
  return 'begin;\n' + contents.join('\n') + '\ncommit;\n';
}
process.stdout.write(stageMigration());
