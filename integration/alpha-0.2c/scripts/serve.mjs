import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { createClient } from '@supabase/supabase-js';
import { stagePublicConfig, verifyStage } from '../managed/target.mjs';
import { serveAvatar } from './avatar-storage.mjs';
import { serveChatEvents } from './chat-events.mjs';
import { appURL, avatarOrigin, credentials, project } from './local.mjs';

const staging = process.argv.includes('--managed-staging') ? stagePublicConfig() : null;
const origin = new URL(staging ? 'http://127.0.0.1:55453' : appURL);
const anonKey = staging ? staging.key : credentials().anonKey;
if (staging) {
  const client = createClient(staging.url, staging.key, { auth: { persistSession: false, autoRefreshToken: false } });
  await verifyStage(client);
}
const preview = resolve(project, process.env.JNX_ALPHA_BASELINE ?? '../../../sites/jnx-preview-public');
const baseline = JSON.parse(readFileSync(resolve(preview, 'frozen-versions.json'), 'utf8'))['alpha/v0.1/'];
const files = new Map();

function add(path, contentType, content) {
  files.set(path, { contentType, content });
}

const page = readFileSync(resolve(project, 'public/index.html'));
for (const path of ['/', '/profile/', '/settings/']) {
  const content = ['/profile/', '/settings/'].includes(path)
    ? page.toString().replace('href="/styles.css"', 'href="/profile/styles.css"') : page;
  add(path, 'text/html; charset=utf-8', content);
}

for (const [path, type] of [
  ['styles.css', 'text/css; charset=utf-8'], ['shared/nav.css', 'text/css; charset=utf-8'],
  ['chat/styles.css', 'text/css; charset=utf-8'], ['profile/styles.css', 'text/css; charset=utf-8'], ['assets/canyon-base.webp', 'image/webp'],
  ['assets/city-base.webp', 'image/webp'],
  ['assets/alpine-base.webp', 'image/webp'], ['assets/manrope.woff2', 'font/woff2'],
  ['assets/space-grotesk.woff2', 'font/woff2'], ['assets/icons.woff2', 'font/woff2'],
]) {
  const content = readFileSync(resolve(preview, 'dist/alpha/v0.1', path));
  if (createHash('sha256').update(content).digest('hex') !== baseline[path]) {
    throw new Error(`Alpha 0.1 baseline mismatch: ${path}`);
  }
  add('/' + path, type, content);
}
add('/integration.css', 'text/css; charset=utf-8', readFileSync(resolve(project, 'public/integration.css')));

const chatSource = readFileSync(resolve(preview, 'dist/alpha/v0.1/chat/index.html'));
if (createHash('sha256').update(chatSource).digest('hex') !== baseline['chat/index.html']) throw new Error('Alpha 0.1 chat markup mismatch');
const gate = page.toString().match(/<section id="gate"[\s\S]*?<\/section>/)[0];
const nav = page.toString().match(/<header class="alpha-nav[\s\S]*?<\/header>/)[0].replace('alpha-nav frame','alpha-nav')
  .replace('<a href="/chat/">','<a href="/chat/" aria-current="page">');
const chat = chatSource.toString().replace(/<script\b[\s\S]*?<\/script>/g, '')
  .replace('<header class="alpha-nav" data-alpha-nav="chat"></header>', nav)
  .replace('<main class="chat-layout">', gate + '<main class="chat-layout" hidden>')
  .replace('<p id="feedback" class="visually-hidden"', '<p id="feedback" class="chat-status"')
  .replace('href="../profile/#profile/self"', 'href="/profile/"')
  .replace('Alpha 0.1</span>', 'Alpha 0.2c</span>')
  .replace('聊天界面原型', '聊天隔离测试')
  .replace('</head>', '<link rel="stylesheet" href="/chat-integration.css"><script type="module" src="/chat-app.js"></script></head>');
add('/chat/', 'text/html; charset=utf-8', chat);
add('/chat-integration.css', 'text/css; charset=utf-8', readFileSync(resolve(project, 'public/chat.css')));

async function bundle(entry, path) {
  const result = await build({
  entryPoints: [resolve(project, entry)],
  bundle: true,
  write: false,
  format: 'esm',
  logLevel: 'warning',
  define: {
    JNX_LOCAL_API: JSON.stringify(staging?.url ?? appURL),
    JNX_MANAGED_SUPABASE: String(Boolean(staging)),
    JNX_AVATAR_ORIGIN: JSON.stringify(staging?.url ?? avatarOrigin),
    JNX_LOCAL_PUBLISHABLE_KEY: JSON.stringify(anonKey),
  },
  });
  add(path, 'text/javascript; charset=utf-8', result.outputFiles[0].contents);
}
await bundle('src/main.js', '/app.js');
await bundle('src/chat-entry.js', '/chat-app.js');

function forward(incoming, outgoing, url, prefix, port) {
  const headers = {};
  for (const name of ['accept', 'accept-profile', 'apikey', 'authorization', 'content-profile', 'content-type', 'content-length', 'prefer', 'range']) {
    if (incoming.headers[name]) headers[name] = incoming.headers[name];
  }
  const upstream = request({
    hostname: '127.0.0.1', port,
    method: incoming.method,
    path: (url.pathname.slice(prefix.length) || '/') + url.search,
    headers,
    timeout: 8000,
  }, (response) => {
    const selected = {};
    for (const name of ['content-type', 'content-range', 'www-authenticate', 'retry-after', 'preference-applied']) {
      if (response.headers[name]) selected[name] = response.headers[name];
    }
    outgoing.writeHead(response.statusCode, selected);
    response.pipe(outgoing);
  });
  upstream.on('error', () => {
    if (outgoing.headersSent) {
      outgoing.destroy();
    } else {
      outgoing.writeHead(503, { 'Content-Type': 'application/json' });
      outgoing.end(JSON.stringify({ message: 'Local service unavailable' }));
    }
  });
  upstream.on('timeout', () => upstream.destroy());
  outgoing.on('close', () => upstream.destroy());
  incoming.pipe(upstream);
}

const server = createServer((incoming, outgoing) => {
  if (incoming.headers.host !== origin.host ||
      (incoming.headers.origin && incoming.headers.origin !== origin.origin)) {
    outgoing.writeHead(403).end();
    return;
  }
  const url = new URL(incoming.url, origin);
  outgoing.setHeader('Cache-Control', 'no-store');
  outgoing.setHeader('X-Content-Type-Options', 'nosniff');
  outgoing.setHeader('Referrer-Policy', 'no-referrer');
  const sources = staging ? ' ' + staging.url : '';
  const socket = staging ? ' wss://' + staging.ref + '.supabase.co' : '';
  outgoing.setHeader('Content-Security-Policy',
    `default-src 'self'; connect-src 'self'${sources}${socket}; img-src 'self' data:${sources}; object-src 'none'; frame-ancestors 'none'; form-action 'self'`);
  if (staging && /^\/(chat\/events|auth\/v1|rest\/v1|storage\/v1)(\/|$)/.test(url.pathname)) {
    outgoing.writeHead(404).end();
    return;
  }
  if (url.pathname === '/chat/events') {
    serveChatEvents(incoming, outgoing, url).catch((error) => {
      if (outgoing.headersSent) outgoing.end();
      else outgoing.writeHead([401, 403].includes(error.status) ? error.status : 503).end();
    });
    return;
  }
  if (url.pathname.startsWith('/storage/v1/object/')) {
    serveAvatar(incoming, outgoing, url.pathname).catch(() => {
      if (outgoing.headersSent) { outgoing.destroy(); return; }
      outgoing.writeHead(503, { 'Content-Type': 'application/json' });
      outgoing.end(JSON.stringify({ message: '本机头像服务暂不可用' }));
    });
    return;
  }
  for (const [prefix, port] of [['/auth/v1', 55434], ['/rest/v1', 55435]]) {
    if (url.pathname.startsWith(prefix + '/') || url.pathname === prefix) {
      forward(incoming, outgoing, url, prefix, port);
      return;
    }
  }
  const file = files.get(url.pathname);
  if (!file || !['GET', 'HEAD'].includes(incoming.method)) {
    outgoing.writeHead(404).end();
    return;
  }
  outgoing.writeHead(200, { 'Content-Type': file.contentType });
  outgoing.end(incoming.method === 'HEAD' ? undefined : file.content);
});
server.listen(Number(origin.port), origin.hostname, () => console.log(`Private JNX integration UI: ${origin.origin}`));
