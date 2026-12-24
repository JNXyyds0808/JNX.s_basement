import { readFileSync } from 'node:fs';

// Generates one transaction for review. It neither connects nor executes.
const files = [
  './profiles-restrict-columns.sql',
  './restrict-conversation-acl.sql',
  '../supabase/migrations/20261224173829_secure_site_updates.sql',
  './administrator-bind.sql',
  './legacy-chat-contract.sql',
];
const replacements = files.map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')
  .replace(/^(?:begin|commit);\s*$/gim, ''));
process.stdout.write('begin;\n' + replacements.join('\n') + '\ncommit;\n');
