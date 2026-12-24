import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { serveAvatar } from './avatar-storage.mjs';
import { appURL, credentials, project } from './local.mjs';

const { anonKey } = credentials();
const origin = new URL(appURL);
const preview = resolve(project, process.env.JNX_ALPHA_BASELINE ?? '../../../sites/jnx-preview-public');
const baseline = JSON.parse(readFileSync(resolve(preview, 'frozen-versions.json'), 'utf8'))['alpha/v0.1/'];
const files = new Map();

function add(path, contentType, content) {
  files.set(path, { contentType, content });
}

const page = readFileSync(resolve(project, 'public/index.html'));
for (const path of ['/', '/chat/', '/profile/', '/settings/']) {
  const content = ['/profile/', '/settings/'].includes(path)
    ? page.toString().replace('href="/styles.css"', 'href="/profile/styles.css"') : page;
  add(path, 'text/html; charset=utf-8', content);
}

for (const [path, type] of [
  ['styles.css', 'text/css; charset=utf-8'], ['shared/nav.css', 'text/css; charset=utf-8'],
  ['profile/styles.css', 'text/css; charset=utf-8'], ['assets/canyon-base.webp', 'image/webp'],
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

const bundle = await build({
  entryPoints: [resolve(project, 'src/main.js')],
  bundle: true,
  write: false,
  format: 'esm',
  logLevel: 'warning',
  define: {
    JNX_LOCAL_API: JSON.stringify(appURL),
    JNX_LOCAL_PUBLISHABLE_KEY: JSON.stringify(anonKey),
  },
});
add('/app.js', 'text/javascript; charset=utf-8', bundle.outputFiles[0].contents);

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
  outgoing.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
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
server.listen(Number(origin.port), origin.hostname, () => console.log(`Local Alpha 0.2b: ${appURL}`));
