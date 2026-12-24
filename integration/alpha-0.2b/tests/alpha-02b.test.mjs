import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { appURL, credentials, fixtureAccounts, localClient, runSQL } from '../scripts/local.mjs';

const fixtures = fixtureAccounts();
const { anonKey } = credentials();
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64');
const uploadOptions = { contentType: 'image/png', upsert: false };

async function login(account) {
  const client = localClient(anonKey);
  const result = await client.auth.signInWithPassword({ email: account.username + '@jnx.local', password: account.password });
  assert.equal(result.error, null);
  return client;
}

const photoPath = (id) => id + '/' + randomUUID() + '.png';
const get = (client, id) => client.from('profiles').select('display_name,bio,avatar_url').eq('id', id).single();
const update = (client, id, data) => client.from('profiles').update(data).eq('id', id).select('display_name,bio,avatar_url');
const script = (file) => readFileSync(new URL('../database/' + file, import.meta.url), 'utf8');

test('own profile and avatar writes work, cross-account writes are rejected and rollback preserves data', async () => {
  const a = await login(fixtures.member);
  const b = await login(fixtures.admin);
  const idA = fixtures.member.id;
  const idB = fixtures.admin.id;
  const avA = a.storage.from('avatars');
  const avB = b.storage.from('avatars');
  const path = photoPath(idA);
  const own = await update(a, idA, { display_name: '<em>合成昵称</em>', bio: '湖畔签名' });
  assert.equal(own.error, null);
  assert.equal(own.data[0].bio, '湖畔签名');
  const visible = await get(b, idA);
  assert.equal(visible.data.display_name, '<em>合成昵称</em>');

  const attempted = await update(b, idA, { display_name: '不能代改' });
  assert.equal(attempted.error, null);
  assert.deepEqual(attempted.data, []);
  const secondDirection = await update(a, idB, { bio: '也不能代改' });
  assert.deepEqual(secondDirection.data, []);
  assert.ok((await update(a, idA, { username: 'should-not-change' })).error);

  assert.ok((await avB.upload(path, image, uploadOptions)).error);
  const uploaded = await avA.upload(path, image, uploadOptions);
  assert.equal(uploaded.error, null);
  const src = avA.getPublicUrl(path).data.publicUrl;
  assert.ok((await update(b, idB, { avatar_url: src })).error);
  assert.equal((await update(a, idA, { avatar_url: src })).data[0].avatar_url, src);
  assert.ok((await avB.remove([path])).error);
  assert.ok((await avA.remove([path])).error); // A live reference is protected.
  const downloaded = await fetch(src);
  assert.equal(downloaded.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), image);

  // A profile update rejected after upload can discard the unreferenced staged image.
  const staged = photoPath(idA);
  assert.equal((await avA.upload(staged, image, uploadOptions)).error, null);
  runSQL(script('pause-profile-writes.sql'));
  try {
    assert.deepEqual((await update(a, idA, { avatar_url: avA.getPublicUrl(staged).data.publicUrl })).data, []);
    assert.ok((await avA.upload(photoPath(idA), image, uploadOptions)).error);
    assert.equal((await avA.remove([staged])).error, null);
    assert.equal((await get(a, idA)).data.avatar_url, src);
    assert.equal((await fetch(src)).status, 200);
  } finally {
    runSQL(script('resume-profile-writes.sql'));
  }
  assert.equal((await update(a, idA, { bio: '已安全恢复' })).data[0].bio, '已安全恢复');
  assert.deepEqual((await update(b, idA, { bio: '仍不可编辑' })).data, []);
});

test('Settings saves profile and avatar and applies device scene and account pins on the homepage', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.JNX_CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => route.request().url().startsWith(appURL + '/') ? route.continue() : route.abort());
  await page.goto(appURL + '/settings/');
  async function signIn(account) {
    await page.locator('body[data-session="guest"]').waitFor();
    await page.locator('#username').fill(account.username);
    await page.locator('#password').fill(account.password);
    await page.locator('#login-submit').click();
    await page.locator('body[data-session="ready"]').waitFor().catch(async (error) => {
      throw new Error('Login did not finish: ' + (await page.locator('#notice').textContent()), { cause: error });
    });
  }
  await signIn(fixtures.member);
  await page.getByLabel('显示名称').fill('观测员 <队长>');
  await page.getByLabel('个性签名').fill('从设置保存到主页');
  await page.getByRole('button', { name: '保存资料' }).click();
  await page.getByText('资料已保存', { exact: true }).waitFor();
  await page.getByLabel('头像图片').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: image });
  await page.getByRole('button', { name: '上传头像' }).click();
  await page.getByText('已保存', { exact: true }).waitFor();

  await page.getByRole('link', { name: '资料', exact: true }).click();
  await page.getByRole('heading', { name: '观测员 <队长>' }).waitFor();
  await page.getByText('从设置保存到主页').waitFor();
  await page.waitForFunction(() => document.getElementById('profile-avatar').naturalWidth > 0);
  assert.equal(await page.locator('#profile-title em').count(), 0);

  await page.getByRole('link', { name: '编辑资料' }).click();
  await page.getByRole('link', { name: '外观环境' }).click();
  await page.getByRole('button', { name: '峡谷庇护所' }).click();
  await page.getByRole('switch', { name: '深夜模式' }).click();
  await page.getByRole('switch', { name: '暂停环境动效' }).click();
  await page.getByRole('link', { name: '置顶偏好' }).click();
  await page.locator('.pin-row').filter({ hasText: 'Code Lab' }).getByRole('button', { name: '取消置顶' }).click();
  await page.getByRole('button', { name: '添加我的主页' }).click();
  await page.locator('.pin-row').filter({ hasText: '我的主页' }).getByRole('button', { name: '上移' }).click();
  await page.getByRole('link', { name: '首页', exact: true }).click();
  await page.locator('body[data-scenery="canyon"][data-scene="night"][data-motion="still"][data-session="ready"]').waitFor();
  const pins = () => page.locator('#home-pins [data-pin-id]').evaluateAll((elements) => elements.map((item) => item.dataset.pinId));
  assert.deepEqual(await pins(), ['archive', 'community', 'profile', 'journal']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await page.getByRole('button', { name: '退出登录' }).click();
  await signIn(fixtures.admin);
  assert.deepEqual(await pins(), ['code', 'archive', 'community', 'journal']);
  assert.equal(await page.locator('body').getAttribute('data-scenery'), 'canyon');
  await page.goto(appURL + '/profile/?member=' + fixtures.member.id);
  await page.getByRole('heading', { name: '观测员 <队长>' }).waitFor();
  assert.equal(await page.getByRole('link', { name: '编辑资料' }).isVisible(), false);
  assert.deepEqual(errors, []);
});
