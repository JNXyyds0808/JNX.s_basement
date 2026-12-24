import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { appURL, credentials, fixtureAccounts, localClient, runSQL } from '../scripts/local.mjs';

const group = '00000000-0000-0000-0000-000000000001';
const people = fixtureAccounts();
const { anonKey } = credentials();
async function account(fixture) {
  const client = localClient(anonKey);
  const result = await client.auth.signInWithPassword({ email: fixture.username + '@jnx.local', password: fixture.password });
  assert.equal(result.error, null);
  return { client, token: result.data.session.access_token };
}
function rpc(user, name, args) { return user.client.rpc('jnx_chat_' + name, args); }
const send = (user, room, content, nonce = randomUUID()) => rpc(user, 'send', { p_room: room, p_content: content, p_nonce: nonce });
const events = (user, room, after, signal) => fetch(appURL + '/chat/events?' + new URLSearchParams({ room, after }), {
  headers: { Authorization: 'Bearer ' + user.token }, signal,
});
function script(file) { return readFileSync(new URL('../database/' + file, import.meta.url), 'utf8'); }

test('history, membership, transactional delivery, mentions and rollback', async () => {
  const a = await account(people.member);
  const b = await account(people.admin);
  const c = await account(people.outsider);
  const latest = await rpc(a, 'history', { p_room: group });
  assert.equal(latest.error, null);
  assert.equal(latest.data.items.length, 40);
  assert.equal(latest.data.more, true);
  assert.ok(latest.data.items.some((item) => item.content === '合成历史 245'));
  assert.equal(latest.data.items.find((item) => item.share).share.answer, '代码示例 <tag>');
  let items = latest.data.items;
  for (let more = latest.data.more; more;) {
    const next = await rpc(a, 'history', { p_room: group, p_before: items[0].at, p_before_id: items[0].id });
    assert.equal(next.error, null);
    items = [...next.data.items, ...items];
    more = next.data.more;
  }
  assert.ok(items.length >= 246);
  assert.equal(new Set(items.map((row) => row.id)).size, items.length);
  for (const [i, row] of items.entries()) {
    if (!i) continue;
    const previous = items[i - 1];
    assert.ok(row.at > previous.at || row.at === previous.at && BigInt(row.id) > BigInt(previous.id));
  }

  const room = (await rpc(a, 'open_dm', { p_peer: people.admin.id })).data;
  assert.equal((await rpc(b, 'open_dm', { p_peer: people.member.id })).data, room);
  const curs = (await rpc(b, 'history', { p_room: room })).data.cursor;
  assert.equal((await rpc(c, 'history', { p_room: room })).error.code, '42501');
  assert.equal((await rpc(c, 'delta', { p_room: room, p_after: '0' })).error.code, '42501');
  assert.equal((await send(c, room, '未授权发送')).error.code, '42501');
  const denied = await events(c, room, curs, AbortSignal.timeout(3000));
  assert.equal(denied.status, 403);
  assert.equal(await denied.text(), '');
  assert.equal((await rpc(c, 'rooms', {})).data.some((item) => item.id === room), false);

  const listener = new AbortController();
  const stream = await events(b, room, curs, AbortSignal.any([listener.signal, AbortSignal.timeout(5500)]));
  assert.equal(stream.status, 200);
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  async function next(kind) {
    for (;;) {
      const split = buffer.indexOf('\n\n');
      if (split === -1) {
        const { value, done } = await reader.read().catch((error) => {
          throw new Error('Event stream ended while waiting for ' + kind, { cause: error });
        });
        assert.equal(done, false);
        buffer += value;
        continue;
      }
      const raw = buffer.slice(0, split);
      buffer = buffer.slice(split + 2);
      if (!raw.startsWith('data: ')) continue;
      const event = JSON.parse(raw.slice(6));
      if (event.type === kind) return event.value;
    }
  }
  try {
    assert.equal(await next('ready'), true);
    await next('rooms');
    const nonce = randomUUID();
    const content = `定向消息 @${people.admin.username} @${people.outsider.username}`;
    const written = await send(a, room, content, nonce);
    assert.equal(written.error, null);
    const replay = await send(a, room, content, nonce);
    assert.equal(replay.data, written.data);
    assert.ok((await send(a, room, content + ' 修改', nonce)).error);
    const pushed = await next('messages');
    assert.deepEqual(pushed.map((item) => item.id), [written.data]);
    assert.equal(pushed[0].mentioned, true);
    const counts = (await next('rooms')).find((item) => item.id === room);
    assert.ok(counts.unread > 0 && counts.mentions > 0);
    assert.equal((await rpc(b, 'mark_read', { p_room: room, p_id: written.data })).error, null);
    const read = (await rpc(b, 'rooms', {})).data.find((item) => item.id === room);
    assert.equal(read.unread, 0);
    assert.equal(read.mentions, 0);
    assert.ok((await rpc(c, 'mark_read', { p_room: room, p_id: written.data })).error);
    assert.ok((await send(a, group, '[JNX_CODE_LAB_SHARE:1]')).error);

    runSQL(script('pause-chat-writes.sql'));
    try {
      assert.ok((await send(a, room, '暂停期间')).error);
      assert.equal((await rpc(b, 'history', { p_room: room })).data.items.at(-1).id, written.data);
    } finally {
      runSQL(script('resume-chat-writes.sql'));
    }
    assert.equal((await send(b, room, '回滚恢复后')).error, null);
    assert.ok((await send(c, room, '恢复后仍不可发送')).error);
    const groupSend = await send(b, group, '群聊发送验收');
    assert.equal(groupSend.error, null);
    const groupRead = await rpc(c, 'history', { p_room: group });
    assert.equal(groupRead.data.items.at(-1).content, '群聊发送验收');
  } finally {
    listener.abort();
    reader.releaseLock();
  }
});

test('approved chat layout opens a private room and catches up after disconnection', async (t) => {
  const sender = await account(people.admin);
  const browser = await chromium.launch({ executablePath: process.env.JNX_CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('**/*', (route) => route.request().url().startsWith(appURL + '/') ? route.continue() : route.abort());
  await page.goto(appURL + '/chat/');
  await page.getByLabel('用户名').fill(people.member.username);
  await page.getByLabel('密码').fill(people.member.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByText('合成历史 245', { exact: true }).waitFor();
  await page.getByText('Code Lab 分享 · AI 生成内容', { exact: true }).click();
  await page.getByText('代码示例 <tag>', { exact: true }).waitFor();
  await page.getByRole('button', { name: '加载更早的消息' }).click();
  await page.getByText('合成历史 180', { exact: true }).waitFor();

  await page.getByRole('button', { name: '发起私聊' }).click();
  const member = page.locator('#dialog-body .chat-member').filter({
    has: page.locator('a[href="/profile/?member=' + people.admin.id + '"]'),
  });
  await member.getByRole('button', { name: '发消息' }).click();
  await page.locator('#thread-title').getByText('合成管理员').waitFor();
  await page.locator('#message-input').fill('聊天 UI 定向发送');
  await page.getByRole('button', { name: '发送消息' }).click();
  await page.locator('#message-log').getByText('聊天 UI 定向发送', { exact: true }).last().waitFor();

  const room = (await rpc(sender, 'open_dm', { p_peer: people.member.id })).data;
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const first = await send(sender, room, '断线期间一');
  const second = await send(sender, room, '断线期间二');
  assert.equal(first.error, null);
  assert.equal(second.error, null);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.locator('#message-log').getByText('断线期间二', { exact: true }).last().waitFor();
  const order = await page.locator('#message-log [data-message]').evaluateAll((rows) => rows.map((row) => row.dataset.message));
  assert.equal(order.filter((id) => id === first.data).length, 1);
  assert.equal(order.filter((id) => id === second.data).length, 1);
  assert.ok(order.indexOf(first.data) < order.indexOf(second.data));
  assert.ok(await page.locator('#message-log a[href="/profile/?member=' + people.admin.id + '"]').count());
  assert.deepEqual(errors, []);
});
