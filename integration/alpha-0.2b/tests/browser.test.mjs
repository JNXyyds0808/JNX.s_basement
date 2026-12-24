import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { appURL, credentials, fixtureAccounts } from '../scripts/local.mjs';

const fixture = fixtureAccounts();

async function browserContext(t, options) {
  const browser = await chromium.launch({
    executablePath: process.env.JNX_CHROMIUM ?? '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext(options);
  // Tests may load only the private loopback test app.
  await context.route('**/*', (route) => route.request().url().startsWith(appURL + '/')
    ? route.continue() : route.abort());
  return context;
}

async function status(page, expected) {
  await page.locator(`body[data-session="${expected}"]`).waitFor();
}

async function enter(page, account, password = account.password) {
  await page.locator('#username').fill(account.username.toUpperCase());
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

test('session persists across pages and tabs, clears on logout, and supports account switching', async (t) => {
  const context = await browserContext(t);
  const page = await context.newPage();
  const scriptErrors = [];
  page.on('pageerror', (error) => scriptErrors.push(error.message));
  await page.goto(appURL);
  await status(page, 'guest');
  await enter(page, fixture.member, 'incorrect-fixture-password');
  await page.getByText('无法登录，请核对用户名和密码。').waitFor();
  await status(page, 'guest');
  assert.equal(await page.locator('#password').inputValue(), '');

  await enter(page, fixture.member);
  await status(page, 'ready');
  assert.equal(await page.locator('#permission').textContent(), '普通成员');
  assert.equal(await page.locator('#display-name').textContent(), fixture.member.displayName);

  await page.getByRole('link', { name: '资料', exact: true }).click();
  await status(page, 'ready');
  assert.equal(await page.locator('#profile-handle').textContent(), '@' + fixture.member.username);
  await page.reload();
  await status(page, 'ready');

  const split = await context.newPage();
  await split.goto(appURL + '/chat/');
  await status(split, 'ready');
  assert.equal(await split.locator('#username-view').textContent(), fixture.member.username);
  await page.getByRole('link', { name: '设置', exact: true }).click();
  await status(page, 'ready');
  await page.getByRole('button', { name: '退出登录' }).click();
  await status(page, 'guest');
  await status(split, 'guest');
  assert.equal(await split.locator('#display-name').isVisible(), false);

  await enter(page, fixture.admin);
  await status(page, 'ready');
  await status(split, 'ready');
  assert.equal(await split.locator('#permission').textContent(), '公告管理员');
  assert.equal(await page.locator('#display-name').textContent(), fixture.admin.displayName);
  await page.goto(appURL + '/profile/');
  await status(page, 'ready');
  assert.equal(await page.locator('#profile-handle').textContent(), '@' + fixture.admin.username);
  assert.deepEqual(scriptErrors, []);
});

test('an unavailable or expired verified session hides identity and can be recovered', async (t) => {
  const context = await browserContext(t);
  const page = await context.newPage();
  await page.goto(appURL);
  await status(page, 'guest');
  await enter(page, fixture.member);
  await status(page, 'ready');

  const userURL = '**/auth/v1/user';
  const offline = (route) => route.fulfill({ status: 503, json: { message: 'Synthetic outage' } });
  await page.route(userURL, offline);
  await page.reload();
  await status(page, 'unavailable');
  assert.equal(await page.locator('#session').isVisible(), false);
  await page.unroute(userURL, offline);
  await page.getByRole('button', { name: '重试' }).click();
  await status(page, 'ready');

  const expired = (route) => route.fulfill({ status: 401, json: { code: 'session_not_found', message: 'Synthetic expiry' } });
  await page.route(userURL, expired);
  await page.reload();
  await status(page, 'expired');
  assert.equal(await page.locator('#session').isVisible(), false);
  await page.unroute(userURL, expired);
  await enter(page, fixture.member);
  await status(page, 'ready');
});

test('account pages fit desktop, iPad portrait and landscape, and narrow mobile widths', async (t) => {
  const context = await browserContext(t);
  const page = await context.newPage();
  const viewports = [[1440, 900], [1180, 820], [820, 1180], [390, 844], [320, 568]];
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(appURL + '/');
    await status(page, 'guest');
    assert.ok(await page.getByRole('link', { name: '设置', exact: true }).isVisible());
    assert.ok(await page.getByRole('button', { name: '登录', exact: true }).isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.landscape')).backgroundImage.includes('alpine-base.webp')), true);
  }
  const publicScript = await (await fetch(appURL + '/app.js')).text();
  assert.equal(publicScript.includes(credentials().serviceKey), false);
});

test('legacy woodfish renders display names as text, keeps standings and preserves the empty state', async (t) => {
  const context = await browserContext(t);
  const page = await context.newPage();
  const source = readFileSync(new URL('../../../woodfish.js', import.meta.url), 'utf8');
  await page.route(appURL + '/legacy-woodfish', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><main></main>',
  }));
  await page.goto(appURL + '/legacy-woodfish');
  await page.evaluate(() => {
    window.fixtureNames = '<em>湖畔 & 排行</em>';
    window.fixtureRanks = [{ user_id: 'fixture', count: 12 }];
    window.supabase = { createClient: () => ({
      auth: {
        getUser: async () => ({ data: { user: { id: 'fixture' } } }),
        onAuthStateChange() {},
      },
      from(table) {
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          limit: async () => ({ data: window.fixtureRanks }),
          in: async () => ({ data: table === 'profiles' ? [{ id: 'fixture', display_name: window.fixtureNames }] : [] }),
          maybeSingle: async () => ({ data: { count: 12 } }),
        };
      },
    }) };
  });
  await page.addScriptTag({ content: source });
  await page.locator('#jnxGameLauncher').click();
  await page.locator('#wfRank .wf-row').waitFor();
  assert.equal(await page.locator('#wfRank .wf-row span').textContent(), '1. <em>湖畔 & 排行</em>');
  assert.equal(await page.locator('#wfRank .wf-row em').count(), 0);
  assert.equal(await page.locator('#wfRank .wf-row b').textContent(), '12');
  await page.locator('#wfClose').click();
  await page.evaluate(() => { window.fixtureRanks = []; });
  await page.locator('#jnxGameLauncher').click();
  await page.getByText('今天还没有人敲木鱼').waitFor();
});

test('legacy announcement button follows the database capability on login and account switch', async (t) => {
  const context = await browserContext(t);
  const page = await context.newPage();
  const oldPath = (name) => new URL('../../../' + name, import.meta.url);
  const pageMarkup = readFileSync(oldPath('index.html'), 'utf8')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<link\b[^>]*>/gi, '');
  const sdk = readFileSync(new URL('../node_modules/@supabase/supabase-js/dist/umd/supabase.js', import.meta.url), 'utf8');
  const core = readFileSync(oldPath('script-core.js'), 'utf8');

  await page.route(appURL + '/legacy-gotrue.js', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: sdk + '\n' + `const testCreate = window.supabase.createClient;
    window.supabase = { createClient: () => {
      window.fixtureClient = testCreate(${JSON.stringify(appURL)}, ${JSON.stringify(credentials().anonKey)},
        { auth: { storageKey: 'jnx-legacy-local-test-session' } });
      return window.fixtureClient;
    } };`,
  }));
  await page.route(appURL + '/legacy-core.js', (route) => route.fulfill({ contentType: 'text/javascript', body: core }));
  // Parser-loaded scripts are required because the old core binds DOMContentLoaded.
  await page.route(appURL + '/legacy-core', (route) => route.fulfill({
    contentType: 'text/html',
    body: pageMarkup.replace('</head>', '<script defer src="/legacy-gotrue.js"></script><script defer src="/legacy-core.js"></script></head>'),
  }));
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.goto(appURL + '/legacy-core');
  await page.waitForFunction(() => window.fixtureClient);
  const button = page.locator('#adminEditButton');
  assert.equal(await button.count(), 1);
  await button.waitFor({ state: 'hidden' });
  async function legacySignIn(account) {
    const result = await page.evaluate(async ({ username, password }) => {
      const { error } = await window.fixtureClient.auth.signInWithPassword({ email: username + '@jnx.local', password });
      return error?.status ?? null;
    }, account);
    assert.equal(result, null);
  }
  await legacySignIn(fixture.admin);
  await button.waitFor({ state: 'visible' });
  await page.evaluate(() => window.fixtureClient.auth.signOut());
  await button.waitFor({ state: 'hidden' });
  await legacySignIn(fixture.member);
  await page.waitForFunction(() => document.getElementById('userMenuName')?.textContent === '合成成员');
  assert.equal(await button.isVisible(), false);
  assert.deepEqual(failures, []);
});
