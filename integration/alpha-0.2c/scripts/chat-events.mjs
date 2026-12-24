import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { backendProject } from './local.mjs';

const listeners = new Set();
let process;
let probe;
const roomPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function listen() {
  if (process) return;
  const psql = spawn('docker', ['compose', '--env-file', '.local/backend.env', 'exec', '-T', 'db',
    'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres'], { cwd: backendProject });
  process = psql;
  for (const output of [psql.stdout, psql.stderr]) {
    createInterface({ input: output }).on('line', (line) => {
      if (line === 'jnx_listener_ready' || line.includes('notification "jnx_chat_events"')) {
        for (const wake of listeners) wake();
      }
    });
  }
  psql.stdin.on('error', () => {});
  psql.on('error', () => {});
  psql.once('close', () => {
    if (process === psql) process = undefined;
    clearInterval(probe);
    if (listeners.size) setTimeout(listen, 1000).unref();
  });
  psql.stdin.write("listen jnx_chat_events;\nselect 'jnx_listener_ready';\n");
  // psql flushes asynchronous notifications when processing its command input.
  probe = setInterval(() => {
    if (!listeners.size) { psql.stdin.end(); clearInterval(probe); return; }
    psql.stdin.write('select 1;\n');
  }, 400);
  probe.unref();
}

export async function serveChatEvents(incoming, outgoing, url) {
  const room = url.searchParams.get('room') ?? '';
  let cursor = url.searchParams.get('after') ?? '0';
  const auth = incoming.headers.authorization;
  if (incoming.method !== 'GET' || !roomPattern.test(room) || !/^\d{1,19}$/.test(cursor)) {
    outgoing.writeHead(400).end(); return;
  }
  if (!auth?.startsWith('Bearer ')) { outgoing.writeHead(401).end(); return; }
  async function rpc(name, params) {
    const result = await fetch('http://127.0.0.1:55435/rpc/' + name, {
      method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(params), signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) throw Object.assign(new Error('Chat authorization or upstream failed'), { status: result.status });
    return result.json();
  }
  if (await rpc('jnx_chat_can_open', { p_room: room }) !== true) {
    outgoing.writeHead(403).end(); return;
  }
  if (outgoing.destroyed) return;
  outgoing.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' });
  outgoing.flushHeaders();
  let active = true;
  let busy = false;
  let requested = false;
  let lastRooms;
  function write(type, value) {
    if (!outgoing.write('data: ' + JSON.stringify({ type, value }) + '\n\n')) outgoing.destroy();
  }
  async function wake() {
    requested = true;
    if (busy || !active) return;
    busy = true;
    try {
      while (requested && active) {
        requested = false;
        const items = await rpc('jnx_chat_delta', { p_room: room, p_after: cursor });
        if (!active) break;
        if (items.length) {
          write('messages', items);
          cursor = items.at(-1).id;
          requested ||= items.length === 41;
        }
        const rooms = await rpc('jnx_chat_rooms', {});
        if (!active) break;
        const serialized = JSON.stringify(rooms);
        if (serialized !== lastRooms) {
          lastRooms = serialized;
          write('rooms', rooms);
        }
      }
    } catch {
      outgoing.end();
    } finally {
      busy = false;
    }
  }
  listeners.add(wake);
  listen();
  const fallback = setInterval(() => {
    if (active) {
      outgoing.write(': heartbeat\n\n');
      wake();
    }
  }, 8000);
  fallback.unref();
  outgoing.on('close', () => {
    active = false;
    clearInterval(fallback);
    listeners.delete(wake);
  });
  write('ready', true);
  wake();
}
