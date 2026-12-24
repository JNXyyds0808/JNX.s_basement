import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { stagePublicConfig, verifyStage } from './target.mjs';

const stage = stagePublicConfig();
const clients = {};
const owners = {};
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64');
const options = { contentType: 'image/png', upsert: false };
const client = () => createClient(stage.url, stage.key, { auth });

async function login(account) {
  const member = client();
  const result = await member.auth.signInWithPassword({ email: account.username.trim().toLowerCase() + '@jnx.local', password: account.password });
  assert.equal(result.error, null);
  assert.equal(result.data.user.id, account.id);
  await member.realtime.setAuth(result.data.session.access_token);
  return member;
}

before(async () => {
  await verifyStage(client());
  const fixture = JSON.parse(readFileSync(new URL('../.local/managed-fixtures.json', import.meta.url), 'utf8'));
  assert.equal(fixture.ref, stage.ref);
  for (const role of ['a', 'b', 'c']) {
    const account = fixture.principals[role];
    assert.match(account.username, new RegExp('^jfx-' + role + '-[0-9a-f]{8}$'));
    assert.match(account.id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    owners[role] = account;
    clients[role] = await login(account);
  }
});
after(async () => {
  for (const member of Object.values(clients)) {
    await member.removeAllChannels();
    await member.auth.signOut({ scope: 'local' });
  }
});

test('hosted Auth refresh and logout, Profile column/row grants, and official Storage ownership', { timeout: 35000 }, async () => {
  const { a, b } = clients;
  const anonymous = client();
  const profile = (member, id) => member.from('profiles').select('id,username,display_name,bio,avatar_url,last_seen_at').eq('id', id).single();
  const update = (member, id, values) => member.from('profiles').update(values).eq('id', id).select('id,display_name,avatar_url');
  const aId = owners.a.id;
  const original = (await profile(a, aId)).data;
  assert.equal(original.username, owners.a.username);
  assert.ok((await profile(anonymous, aId)).error);
  assert.equal((await profile(b, aId)).data.id, aId);

  const sessionClient = await login({ ...owners.a, username: ' ' + owners.a.username.toUpperCase() + ' ' });
  const user = await sessionClient.auth.getUser();
  assert.equal(user.error, null);
  assert.equal(user.data.user.id, aId);
  const refreshed = await sessionClient.auth.refreshSession();
  assert.equal(refreshed.error, null);
  const refreshToken = refreshed.data?.session?.refresh_token;
  assert.ok(refreshToken);
  assert.equal((await sessionClient.auth.signOut({ scope: 'local' })).error, null);
  const revoked = await anonymous.auth.refreshSession({ refresh_token: refreshToken });
  assert.ok(revoked.error);

  const path = aId + '/' + randomUUID() + '.png';
  const invalid = aId + '/' + randomUUID() + '.svg';
  const aBucket = a.storage.from('avatars');
  const bBucket = b.storage.from('avatars');
  try {
    const own = await update(a, aId, { display_name: '合成昵称', bio: '合成签名', last_seen_at: new Date().toISOString() });
    assert.equal(own.error, null);
    assert.equal(own.data[0].display_name, '合成昵称');
    const cross = await update(b, aId, { display_name: '拒绝代改' });
    assert.equal(cross.error, null);
    assert.deepEqual(cross.data, []);
    assert.equal((await update(a, aId, { username: 'rename-denied' })).error?.code, '42501');
    assert.equal((await update(a, aId, { id: randomUUID() })).error?.code, '42501');
    assert.equal((await update(a, aId, { created_at: new Date().toISOString() })).error?.code, '42501');
    assert.ok((await bBucket.upload(path, image, options)).error);
    assert.ok((await aBucket.upload(invalid, Buffer.from('<svg/>'), { contentType: 'image/svg+xml' })).error);
    const uploaded = await aBucket.upload(path, image, options);
    assert.ok(!uploaded.error, uploaded.error?.message);
    assert.equal((await aBucket.update(path, image, { contentType: options.contentType })).error, null);
    const wrongWrite = await bBucket.update(path, Buffer.from('cross-account'), { contentType: options.contentType });
    assert.ok(wrongWrite.error);
    const url = aBucket.getPublicUrl(path).data.publicUrl;
    assert.ok((await update(b, owners.b.id, { avatar_url: url })).error);
    assert.equal((await update(a, aId, { avatar_url: url })).data?.[0]?.avatar_url, url);
    const removed = await bBucket.remove([path]);
    assert.ok(removed.error || removed.data.length === 0);
    const mine = await aBucket.remove([path]);
    assert.ok(mine.error || mine.data.length === 0);
    const downloaded = await fetch(url + '?check=' + randomUUID(), { cache: 'no-store' });
    assert.equal(downloaded.status, 200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), image);
    assert.equal((await update(a, aId, { avatar_url: original.avatar_url })).error, null);
    const cleanup = await aBucket.remove([path]);
    assert.equal(cleanup.error, null);
    assert.equal(cleanup.data.length, 1);
  } finally {
    await update(a, aId, { avatar_url: original.avatar_url, display_name: original.display_name, bio: original.bio, last_seen_at: original.last_seen_at });
    await aBucket.remove([path]);
  }
});

function subscribe(member, topic, isPrivate = true) {
  const channel = member.channel(topic, { config: { private: isPrivate } });
  let push;
  const delivered = new Promise((resolve) => { push = resolve; });
  channel.on('broadcast', { event: 'wake' }, (event) => push(event.payload));
  const status = new Promise((resolve) => {
    channel.subscribe((state, error) => {
      if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT'].includes(state)) resolve({ state, error });
    }, 10000);
  });
  return { channel, delivered, status };
}

test('hosted Realtime denies nonmember private joins and never routes private wakes to public topics', { timeout: 35000 }, async () => {
  const { a, b, c } = clients;
  const ownInbox = subscribe(c, 'jnx.chat.inbox.' + owners.c.id);
  assert.equal((await ownInbox.status).state, 'SUBSCRIBED');
  const room = await a.rpc('jnx_chat_open_dm', { p_peer: owners.b.id });
  assert.equal(room.error, null);
  const roomId = room.data;
  const topic = 'jnx.chat.room.' + roomId;
  const aa = subscribe(a, topic);
  const bb = subscribe(b, topic);
  const cc = subscribe(c, topic);
  assert.equal((await aa.status).state, 'SUBSCRIBED');
  assert.equal((await bb.status).state, 'SUBSCRIBED');
  const denied = await cc.status;
  assert.equal(denied.state, 'CHANNEL_ERROR');
  assert.match(String(denied.error?.message), /authori|permission|private|forbidden|denied/i);
  await c.removeChannel(cc.channel);
  // A public channel with the same name must never receive a private broadcast.
  const publicJoin = subscribe(c, topic, false);
  const publicStatus = (await publicJoin.status).state;
  assert.ok(['SUBSCRIBED', 'CHANNEL_ERROR'].includes(publicStatus));

  const token = randomUUID();
  const text = '合成私聊验收 ' + token;
  const send = await a.rpc('jnx_chat_send', { p_room: roomId, p_content: text, p_nonce: token });
  assert.equal(send.error, null);
  const delivery = await Promise.race([
    bb.delivered,
    new Promise((_, reject) => setTimeout(() => reject(new Error('No authorized Realtime wake was delivered.')), 9500).unref()),
  ]);
  assert.equal(delivery.wake, true);
  assert.ok(Object.keys(delivery).every((key) => key === 'wake' || key === 'id'));
  if (delivery.id !== undefined) assert.match(delivery.id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
  const history = await b.rpc('jnx_chat_history', { p_room: roomId });
  assert.equal(history.error, null);
  assert.ok(history.data.items.some((entry) => entry.content === text));
  assert.equal((await c.rpc('jnx_chat_history', { p_room: roomId })).error?.code, '42501');
  assert.equal((await c.rpc('jnx_chat_send', { p_room: roomId, p_content: '拒绝写入', p_nonce: randomUUID() })).error?.code, '42501');
  if (publicStatus === 'SUBSCRIBED') {
    const escaped = await Promise.race([
      publicJoin.delivered.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 1500)),
    ]);
    assert.equal(escaped, false);
  }
});
