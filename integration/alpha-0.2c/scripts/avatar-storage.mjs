const route = '/storage/v1/object/';
const pathPattern = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;
const table = 'http://127.0.0.1:55435/jnx_fixture_avatars';
const limit = 5 * 1024 * 1024;

function json(outgoing, status, data) {
  outgoing.writeHead(status, { 'Content-Type': 'application/json' });
  outgoing.end(JSON.stringify(data));
}

function failure(outgoing, status, message) {
  json(outgoing, status, { statusCode: String(status), error: message, message });
}

async function bodyBytes(incoming, max) {
  if (Number(incoming.headers['content-length']) > max) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of incoming) {
    size += chunk.length;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readPublic(outgoing, path) {
  const url = new URL(table);
  url.search = new URLSearchParams({ path: 'eq.' + path, select: 'mime,content' });
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return failure(outgoing, 503, '本机头像服务暂不可用');
  const [object] = await response.json();
  if (!object) return failure(outgoing, 404, '头像不存在');
  outgoing.writeHead(200, { 'Content-Type': object.mime });
  outgoing.end(Buffer.from(object.content.slice(2), 'hex'));
}

async function upload(incoming, outgoing, path) {
  const content = await bodyBytes(incoming, limit);
  if (!content?.length) return failure(outgoing, 413, '头像大小不符合要求');
  const response = await fetch(table, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: incoming.headers.authorization ?? '' },
    body: JSON.stringify({ path, mime: incoming.headers['content-type'], content: '\\x' + content.toString('hex') }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const status = response.status === 400 ? 400 : response.status;
    return failure(outgoing, status, '头像未保存');
  }
  json(outgoing, 200, { Key: 'avatars/' + path, Id: path });
}

async function remove(incoming, outgoing) {
  const bytes = await bodyBytes(incoming, 2048);
  let path;
  try {
    const { prefixes } = JSON.parse(bytes?.toString() ?? '');
    if (Array.isArray(prefixes) && prefixes.length === 1) path = prefixes[0];
  } catch {
    return failure(outgoing, 400, '无法读取头像路径');
  }
  if (typeof path !== 'string' || !pathPattern.test(path)) return failure(outgoing, 400, '头像路径无效');
  const url = new URL(table);
  url.search = new URLSearchParams({ path: 'eq.' + path, select: 'path' });
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: incoming.headers.authorization ?? '', Prefer: 'return=representation' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return failure(outgoing, response.status, '头像未移除');
  const rows = await response.json();
  if (rows.length === 0) return failure(outgoing, 403, '头像未移除');
  json(outgoing, 200, rows.map((row) => ({ name: row.path })));
}

// Local-only Storage subset. PostgREST binds the caller's real Auth JWT to database RLS.
export async function serveAvatar(incoming, outgoing, pathname) {
  const suffix = pathname.slice(route.length);
  if (incoming.method === 'DELETE' && suffix === 'avatars') return remove(incoming, outgoing);
  const isPublic = incoming.method === 'GET' && suffix.startsWith('public/avatars/');
  const isUpload = incoming.method === 'POST' && suffix.startsWith('avatars/');
  if (isPublic || isUpload) {
    const path = suffix.slice((isPublic ? 'public/avatars/' : 'avatars/').length);
    if (pathPattern.test(path)) return isPublic ? readPublic(outgoing, path) : upload(incoming, outgoing, path);
  }
  failure(outgoing, 404, '头像路径不存在');
}
