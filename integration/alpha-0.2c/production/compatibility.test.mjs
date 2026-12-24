import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { stagePublicConfig, verifyStage } from '../managed/target.mjs';

const host = stagePublicConfig();
const make = () => createClient(host.url, host.key, { auth: { persistSession: false, autoRefreshToken: false } });
const fixtures = JSON.parse(readFileSync(new URL('../.local/managed-fixtures.json', import.meta.url)));
const rpc = (client, operation, args = {}) => client.rpc('jnx2_chat_' + operation, args);
const group = '00000000-0000-0000-0000-000000000001';

function subscribe(client, room) {
  const channel = client.channel('jnx.release.room.' + room, { config: { private: true } });
  let push;
  const wake = new Promise((resolve) => { push = resolve; });
  channel.on('broadcast', { event: 'wake' }, (event) => push(event.payload));
  const status = new Promise((resolve) => {
    channel.subscribe((state, error) => {
      if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT'].includes(state)) resolve({ state, error });
    }, 7000);
  });
  return { wake, status };
}

test('managed release uses legacy rows, protected membership, and commit-ordered private events', { timeout: 35000 }, async (t) => {
  assert.equal(fixtures.ref, host.ref);
  await verifyStage(make());
  const clients = {};
  for (const role of ['a', 'b', 'c']) {
    const person = fixtures.principals[role];
    assert.match(person.username, /^jfx-[abc]-[0-9a-f]{8}$/);
    const member = clients[role] = make();
    const auth = await member.auth.signInWithPassword({ email: person.username + '@jnx.local', password: person.password });
    assert.equal(auth.error, null);
    await member.realtime.setAuth(auth.data.session.access_token);
  }
  t.after(async () => {
    await Promise.allSettled(Object.values(clients).map(async (client) => {
      await client.removeAllChannels();
      await client.auth.signOut({ scope: 'local' });
      client.realtime.disconnect();
    }));
  });
  const { a, b, c } = clients;
  const latest = await rpc(a, 'history', { p_room: group });
  assert.equal(latest.error, null);
  assert.equal(latest.data.items.length, 40);
  assert.ok(latest.data.items.some((message) => message.content === '历史消息 245'));
  assert.equal(latest.data.items.find((message) => message.share)?.share.answer, '来自旧业务表');
  const edge = latest.data.items[0];
  const earlier = await rpc(a, 'history', { p_room: group, p_before: edge.at, p_before_id: edge.id });
  assert.equal(earlier.error, null);
  assert.ok(earlier.data.items.every((message) => !latest.data.items.some((current) => current.id === message.id)));

  const groupSend = await rpc(b, 'send', { p_room: group, p_content: '@' + fixtures.principals.a.username + ' 兼容验收', p_nonce: randomUUID() });
  assert.equal(groupSend.error, null);
  const legacyGroup = await a.from('chat_messages').select('id,content').eq('id', groupSend.data).single();
  assert.equal(String(legacyGroup.data.id), groupSend.data);
  const rooms = await rpc(a, 'rooms');
  assert.equal(rooms.error, null);
  assert.ok(rooms.data.find((room) => room.id === group).mentions > 0);
  assert.equal((await rpc(a, 'mark_read', { p_room: group, p_id: groupSend.data })).error, null);

  const dm = await rpc(a, 'open_dm', { p_peer: fixtures.principals.b.id });
  assert.equal(dm.error, null);
  assert.equal((await rpc(b, 'open_dm', { p_peer: fixtures.principals.a.id })).data, dm.data);
  const room = dm.data;
  const legacyRoom = await a.from('private_conversations').select('id').eq('unique_id', room).single();
  assert.equal(legacyRoom.error, null);
  assert.equal((await c.from('private_conversation_members').insert({
    conversation_id: legacyRoom.data.id, user_id: fixtures.principals.c.id,
  })).error?.code, '42501');
  assert.equal((await rpc(c, 'history', { p_room: room })).error?.code, '42501');
  const receiver = subscribe(b, room);
  const outsider = subscribe(c, room);
  assert.equal((await receiver.status).state, 'SUBSCRIBED');
  const denial = await outsider.status;
  assert.equal(denial.state, 'CHANNEL_ERROR');
  assert.match(denial.error?.message ?? '', /authori|permission|private|forbidden|denied/i);

  const initial = await rpc(b, 'history', { p_room: room });
  assert.equal(initial.error, null);
  const msg = { p_room: room, p_content: '私聊兼容验收 ' + randomUUID(), p_nonce: randomUUID() };
  const sent = await rpc(a, 'send', msg);
  assert.equal(sent.error, null);
  assert.equal((await rpc(a, 'send', msg)).data, sent.data);
  const delivered = await Promise.race([receiver.wake,
    new Promise((_, reject) => setTimeout(() => reject(Error('No Realtime wake')), 8500).unref())]);
  assert.equal(delivered.wake, true);
  assert.ok(Object.keys(delivered).every((key) => ['id','wake'].includes(key)));
  const delta = await rpc(b, 'delta', { p_room: room, p_after: initial.data.cursor });
  assert.equal(delta.error, null);
  assert.deepEqual(delta.data.map(({ id }) => id), [sent.data]);
  const legacyPrivate = await b.from('private_messages').select('id,content').eq('id', sent.data).single();
  assert.equal(legacyPrivate.data.content, msg.p_content);
  assert.equal((await rpc(b, 'mark_read', { p_room: room, p_id: sent.data })).error, null);
  assert.equal((await rpc(c, 'send', { ...msg, p_nonce: randomUUID() })).error?.code, '42501');
});
