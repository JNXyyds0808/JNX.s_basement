import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { stageTarget } from './target.mjs';

const host = stageTarget();
const fixtures = JSON.parse(readFileSync(new URL('../.local/managed-fixtures.json', import.meta.url), 'utf8'));
assert.equal(fixtures.ref, host.ref);
const fixture = fixtures.principals.a;
assert.match(fixture.username, /^jfx-a-[0-9a-f]{8}$/);
const origin = process.env.JNX_SMOKE_PAGES === '1' ? 'http://127.0.0.1:55463' : 'http://127.0.0.1:55453';
const mount = process.env.JNX_SMOKE_PAGES === '1' ? '/JNX.s_basement' : '';
const proxyValue = process.env.HTTPS_PROXY ?? process.env.https_proxy;
const browser = await chromium.launch({
  executablePath: process.env.JNX_CHROMIUM ?? '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
  ...(proxyValue ? { proxy: { server: new URL(proxyValue).origin, bypass: '127.0.0.1,localhost' } } : {}),
});
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('**/*', (route) => {
    const requested = new URL(route.request().url()).origin;
    return [origin, host.url].includes(requested) ? route.continue() : route.abort();
  });
  if (mount) {
    await page.goto(origin + mount + '/');
    await page.getByRole('heading', { name: '特别企划' }).waitFor();
    assert.equal(await page.getByRole('link', { name: '旧版基地' }).getAttribute('href'), mount + '/legacy.html');
    assert.equal(await page.locator('.feature-card').getAttribute('href'), mount + '/christmas/');
  }
  await page.goto(origin + mount + '/chat/');
  await page.getByLabel('用户名').fill(fixture.username);
  await page.getByLabel('密码').fill(fixture.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.locator('#thread-title').waitFor();
  await page.locator('#gate').waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: '资料', exact: true }).click();
  const handle = page.locator('#profile-handle');
  await handle.waitFor();
  assert.equal(await handle.textContent(), '@' + fixture.username);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: '设置', exact: true }).click();
  await page.getByRole('heading', { name: '资料管理' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  await page.getByRole('button', { name: '退出登录' }).click();
  await page.getByRole('button', { name: '登录', exact: true }).waitFor();
  console.log('Hosted staging UI smoke passed: Auth, chat, profile, mobile settings, logout.');
} finally {
  await browser.close();
}
