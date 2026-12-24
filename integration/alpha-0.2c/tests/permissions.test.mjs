import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { appURL, credentials, fixtureAccounts, localClient, runSQL } from '../scripts/local.mjs';

const { anonKey } = credentials();
const fixture = fixtureAccounts();
const anonymous = localClient(anonKey);

async function authenticate(account) {
  const client = localClient(anonKey);
  const { error } = await client.auth.signInWithPassword({
    email: `${account.username}@jnx.local`, password: account.password,
  });
  assert.equal(error, null);
  return client;
}

async function capability(client, expected) {
  const result = await client.rpc('can_manage_site_updates');
  assert.equal(result.error, null);
  assert.equal(result.data, expected);
}

async function insert(client, title) {
  return client.from('site_updates').insert({ title, content: 'Alpha 0.2a 合成验证' }).select('id, title').single();
}

async function update(client, id, title) {
  return client.from('site_updates').update({ title }).eq('id', id).select('id, title');
}

function permissionError(result) {
  assert.ok(result.error);
  assert.equal(result.error.code, '42501');
}

test('anonymous can read announcements and cannot write or check the private admin role', async () => {
  const read = await anonymous.from('site_updates').select('id').limit(1);
  assert.equal(read.error, null);
  assert.equal(read.data.length, 1);
  permissionError(await insert(anonymous, '匿名写入'));
  permissionError(await update(anonymous, read.data[0].id, '匿名编辑'));
  permissionError(await anonymous.rpc('can_manage_site_updates'));
});

test('real Auth refreshes a signed-in session and logout invalidates its refresh token', async () => {
  const client = await authenticate(fixture.member);
  const refreshed = await client.auth.refreshSession();
  assert.equal(refreshed.error, null);
  assert.equal(refreshed.data.user.id, fixture.member.id);
  const token = refreshed.data.session.refresh_token;
  assert.ok(token);
  const logout = await client.auth.signOut({ scope: 'local' });
  assert.equal(logout.error, null);
  const anonymousUser = await client.auth.getSession();
  assert.equal(anonymousUser.data.session, null);
  const rejected = await localClient(anonKey).auth.refreshSession({ refresh_token: token });
  assert.ok(rejected.error);
  assert.equal(rejected.data.session, null);
});

test('member and admin remain isolated even with the old permissive policies present', async () => {
  const policyProof = runSQL(`select polname from pg_policy where polrelid='public.site_updates'::regclass
    and polpermissive and polname like 'fixture_updates_legacy_%';`);
  assert.match(policyProof, /fixture_updates_legacy_insert/);
  assert.match(policyProof, /fixture_updates_legacy_update/);
  const member = await authenticate(fixture.member);
  const admin = await authenticate(fixture.admin);
  await capability(member, false);
  await capability(admin, true);
  const written = await insert(admin, '管理员合成公告');
  assert.equal(written.error, null);
  const id = written.data.id;

  permissionError(await insert(member, '成员不应发布'));
  const blocked = await update(member, id, '成员不应修改');
  assert.equal(blocked.error, null);
  assert.deepEqual(blocked.data, []);
  const unchanged = await member.from('site_updates').select('title').eq('id', id).single();
  assert.equal(unchanged.data.title, written.data.title);

  const changed = await update(admin, id, '管理员可以修改');
  assert.equal(changed.error, null);
  assert.equal(changed.data[0].title, '管理员可以修改');
  permissionError(await admin.from('site_updates').update({ id: randomUUID() }).eq('id', id).select('id'));

  const own = await member.from('profiles').select('id').eq('id', fixture.member.id).single();
  assert.equal(own.error, null);
  assert.equal(own.data.id, fixture.member.id);
  const other = await member.from('profiles').select('id').eq('id', fixture.admin.id);
  assert.equal(other.error, null);
  assert.deepEqual(other.data, [{ id: fixture.admin.id }]);

  const token = (await member.auth.getSession()).data.session.access_token;
  const privateSchema = await fetch(appURL + '/rest/v1/announcement_admins', {
    headers: { apikey: anonKey, Authorization: 'Bearer ' + token, 'Accept-Profile': 'jnx_security' },
  });
  assert.equal(privateSchema.status, 406);

  const changedMetadata = await member.auth.updateUser({ data: { username: 'jnxyyds', role: 'admin' } });
  assert.equal(changedMetadata.error, null);
  await capability(member, false);
  permissionError(await insert(member, '资料字段不授予权限'));
});

test('admin permission removal takes effect for the existing authenticated session', async () => {
  const admin = await authenticate(fixture.admin);
  const id = fixture.admin.id;
  await capability(admin, true);
  runSQL(`delete from jnx_security.announcement_admins where user_id = '${id}';`);
  try {
    await capability(admin, false);
    permissionError(await insert(admin, '移除身份后的写入'));
  } finally {
    runSQL(`insert into jnx_security.announcement_admins (user_id) values ('${id}');`);
  }
  await capability(admin, true);
});

test('rollback pauses only writes and resuming restores admin-only access', async () => {
  const admin = await authenticate(fixture.admin);
  const member = await authenticate(fixture.member);
  const original = await insert(admin, '回滚对照公告');
  assert.equal(original.error, null);
  runSQL(readFileSync(new URL('../database/pause-site-updates-writes.sql', import.meta.url), 'utf8'));
  try {
    await capability(admin, false);
    permissionError(await insert(admin, '暂停中的写入'));
    permissionError(await insert(member, '暂停中的普通写入'));
    const blocked = await update(admin, original.data.id, '暂停中的编辑');
    assert.equal(blocked.error, null);
    assert.deepEqual(blocked.data, []);
    const retained = await anonymous.from('site_updates').select('title').eq('id', original.data.id).single();
    assert.equal(retained.error, null);
    assert.equal(retained.data.title, original.data.title);
  } finally {
    runSQL(readFileSync(new URL('../database/resume-site-updates-writes.sql', import.meta.url), 'utf8'));
  }
  await capability(admin, true);
  const resumed = await update(admin, original.data.id, '恢复后的编辑');
  assert.equal(resumed.error, null);
  assert.equal(resumed.data[0].title, '恢复后的编辑');
  permissionError(await insert(member, '恢复后普通写入仍受限'));
});
