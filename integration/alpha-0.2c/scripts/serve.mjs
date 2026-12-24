import { createServer, request } from 'node:http';
import { buildUi } from './build-ui.mjs';
import { createClient } from '@supabase/supabase-js';
import { stagePublicConfig, verifyStage } from '../managed/target.mjs';
import { serveAvatar } from './avatar-storage.mjs';
import { serveChatEvents } from './chat-events.mjs';
import { appURL, avatarOrigin, credentials } from './local.mjs';

const staging = process.argv.includes('--managed-staging') ? stagePublicConfig() : null;
const origin = new URL(staging ? 'http://127.0.0.1:55453' : appURL);
const anonKey = staging ? staging.key : credentials().anonKey;
if (staging) {
  const client = createClient(staging.url, staging.key, { auth: { persistSession: false, autoRefreshToken: false } });
  await verifyStage(client);
}
const files = await buildUi({
  api: staging?.url ?? appURL,
  imageOrigin: staging?.url ?? avatarOrigin,
  anonKey,
  managed: Boolean(staging),
});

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
