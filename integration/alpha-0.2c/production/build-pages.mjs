import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { buildUi } from '../scripts/build-ui.mjs';
import { project } from '../scripts/local.mjs';
import { stagePublicConfig } from '../managed/target.mjs';

const baseline = '9a05b6039d51a152ff0cf1f0cfbd7f3ba4f70f3c';
const root = resolve(project, '../..');
const legacy = execFileSync('git', ['show', baseline + ':index.html'], { cwd: root, encoding: 'utf8' });
const production = process.argv.includes('--production');
const mount = '/JNX.s_basement';
const legacySource = execFileSync('git', ['show', baseline + ':script-core.js'], { cwd: root, encoding: 'utf8' });
const publicConfig = production ? {
  url: legacySource.match(/const SUPABASE_URL = "(https:\/\/[a-z0-9]+\.supabase\.co)"/)?.[1],
  key: legacySource.match(/const SUPABASE_KEY = "(sb_publishable_[A-Za-z0-9_-]+)"/)?.[1],
} : stagePublicConfig();
if (!publicConfig.url || !publicConfig.key) throw new Error('Could not identify the already-published public client configuration.');

const files = await buildUi({
  api: publicConfig.url, anonKey: publicConfig.key, imageOrigin: publicConfig.url,
  managed: true, mount, released: true, legacyContract: true,
});
const out = resolve(project, '.local/pages-' + (production ? 'production' : 'staging'), mount.slice(1));
const output = {};
function add(relative, content) {
  const destination = resolve(out, relative);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, content);
  output[relative] = createHash('sha256').update(content).digest('hex');
}
for (const [path, { content }] of files) {
  const name = path.slice(1) + (path.endsWith('/') ? 'index.html' : '');
  if (path === '/') add('index.html', content);
  else add(name, content);
}
add('legacy.html', production ? readFileSync(resolve(root,'legacy.html')) : legacy);
if (production) {
  // The 0.3.1 Pages layer is maintained as editable static files at the repo root.
  const files = execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0');
  for(const file of files) {
    if(!file || file.startsWith('integration/') || file.startsWith('.') ||
       ['app.js','chat-app.js','chat/index.html','profile/index.html','settings/index.html','shared/platform.js'].includes(file)) continue;
    add(file,readFileSync(resolve(root,file)));
  }
}
// The candidate contains only the release overlay; the original site assets stay unchanged at merge.
writeFileSync(resolve(out, '../manifest.json'), JSON.stringify({ baseline, mount, files: output }, null, 2) + '\n');
console.log('Assembled Pages overlay at ' + out + ' (' + Object.keys(output).length + ' files).');
