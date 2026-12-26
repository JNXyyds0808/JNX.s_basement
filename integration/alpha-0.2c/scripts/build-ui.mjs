import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { project } from './local.mjs';

function rewriteStaticLinks(source, mount) {
  return source.replace(/((?:href|src)=["']|url\(["']?)\/(?!\/)/g, '$1' + mount + '/');
}

function prepareHome(source) {
  return source.replaceAll('Alpha 0.2c · 隔离测试', 'JNX 2.0')
    .replace('<title>JNX · Alpha 0.2c</title>', '<title>JNX 2.0 · 个人数字基地</title>')
    .replace('<h1>JNX<span>.</span></h1><p id="welcome" class="greeting"></p>',
      '<div class="hero-label"><span class="live-dot"></span> PERSONAL DIGITAL BASE</div><h1>JNX<span>.</span></h1><p id="welcome" class="greeting"></p><a class="primary-link" href="#workbench">进入工作台</a>')
    .replace('<section id="workbench"', `<section class="feature-section" aria-labelledby="feature-title">
      <div class="section-head"><h2 id="feature-title">特别企划</h2></div>
      <a class="feature-card" href="/christmas/"><span class="feature-copy"><span class="feature-season">季节活动</span><strong>圣诞庭院</strong><span class="feature-description">在树灯下坐一会儿，给雪夜留一句话。</span><span class="feature-link">进入庭院 ↗</span></span><img src="/assets/christmas-cover.webp" alt="" width="960" height="454"></a>
      </section><section id="workbench"`)
    .replace('</section>\n    <section id="profile"', `<section id="catalog" class="catalog" aria-labelledby="catalog-title">
      <div class="section-head"><h2 id="catalog-title">模块目录</h2><a class="button subtle" href="/legacy.html">旧版基地</a></div>
      <div class="integration-pins"><a class="integration-pin" href="/chat/">JNX 社区</a><a class="integration-pin" href="/archive.html">写作档案</a><a class="integration-pin" href="/profile/">个人主页</a><a class="integration-pin" href="/settings/">基地设置</a><a class="integration-pin" href="/legacy.html">Code Lab · 积分 · 小游戏</a><a class="integration-pin" href="/CHANGELOG.md">更新日志</a></div></section></section>
      <section id="profile"`);
}

export async function buildUi({ api, imageOrigin, anonKey, managed = false,
  legacyContract = false, mount = '', released = false }) {
  const preview = resolve(project, process.env.JNX_ALPHA_BASELINE ?? '../../../sites/jnx-preview-public');
  const baseline = JSON.parse(readFileSync(resolve(preview, 'frozen-versions.json'), 'utf8'))['alpha/v0.1/'];
  const files = new Map();

  function frozenAsset(path) {
    const content = readFileSync(resolve(preview, 'dist/alpha/v0.1', path));
    if (createHash('sha256').update(content).digest('hex') !== baseline[path]) {
      throw new Error(`Alpha 0.1 baseline mismatch: ${path}`);
    }
    return content;
  }

  function add(path, contentType, content) {
    if (released && /^(text\/html|text\/css|text\/plain)/.test(contentType)) {
      content = content.toString().replace(/[ \t\r]+$/gm, '');
    }
    if (mount && /^(text\/html|text\/css)/.test(contentType)) {
      content = rewriteStaticLinks(content.toString(), mount);
      if (contentType.startsWith('text/html')) {
        const socket = api.replace('https://', 'wss://');
        const policy = `default-src 'self'; connect-src 'self' ${api} ${socket}; img-src 'self' data: ${imageOrigin}; object-src 'none'; base-uri 'none'; form-action 'self'`;
        content = content.replace('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">`);
      }
    }
    files.set(path, { contentType, content });
  }

  const source = readFileSync(resolve(project, 'public/index.html'), 'utf8');
  const page = released ? prepareHome(source) : source;
  for (const path of ['/', '/profile/', '/settings/']) {
    const content = ['/profile/', '/settings/'].includes(path)
      ? page.replace('href="/styles.css"', 'href="/profile/styles.css"') : page;
    add(path, 'text/html; charset=utf-8', content);
  }

  for (const [path, type] of [
    ['styles.css', 'text/css; charset=utf-8'], ['shared/nav.css', 'text/css; charset=utf-8'],
    ['chat/styles.css', 'text/css; charset=utf-8'], ['profile/styles.css', 'text/css; charset=utf-8'], ['assets/christmas-cover.webp', 'image/webp'], ['assets/canyon-base.webp', 'image/webp'],
    ['assets/city-base.webp', 'image/webp'],
    ['assets/alpine-base.webp', 'image/webp'], ['assets/manrope.woff2', 'font/woff2'],
    ['assets/space-grotesk.woff2', 'font/woff2'], ['assets/icons.woff2', 'font/woff2'],
    ['assets/manrope-LICENSE.txt', 'text/plain; charset=utf-8'],
    ['assets/space-grotesk-LICENSE.txt', 'text/plain; charset=utf-8'],
    ['assets/icons-LICENSE.txt', 'text/plain; charset=utf-8'],
  ]) {
    const content = frozenAsset(path);
    const output = path === 'shared/nav.css'
      ? content.toString() + '\n' + readFileSync(resolve(project, 'public/navigation.css'), 'utf8')
      : content;
    add('/' + path, type, output);
  }
  add('/integration.css', 'text/css; charset=utf-8', readFileSync(resolve(project, 'public/integration.css')));

  const chatSource = frozenAsset('chat/index.html').toString();
  const icons = runInNewContext(frozenAsset('shared/icons.js').toString() + '\nlineIcon;', {}, {
    filename: 'alpha-0.1-icons.js', timeout: 100,
  });
  const gate = page.match(/<section id="gate"[\s\S]*?<\/section>/)[0];
  const nav = page.match(/<header class="alpha-nav[\s\S]*?<\/header>/)[0].replace('alpha-nav frame','alpha-nav')
    .replace('<a href="/chat/">','<a href="/chat/" aria-current="page">');
  const chat = chatSource.replace(/<script\b[\s\S]*?<\/script>/g, '')
    .replace('<header class="alpha-nav" data-alpha-nav="chat"></header>', nav)
    .replace('<main class="chat-layout">', gate + '<main class="chat-layout" hidden>')
    .replace(/<span class="icon" aria-hidden="true">([a-z_]+)<\/span>/g,
      (_element, icon) => `<span class="icon" aria-hidden="true">${icons(icon)}</span>`)
    .replace('<p id="feedback" class="visually-hidden" role="status"></p>', '')
    .replace('<footer class="release-footer">', '<footer class="release-footer"><span id="feedback" class="chat-status" role="status"></span>')
    .replace('href="../profile/#profile/self"', 'href="/profile/"')
    .replace('Alpha 0.1</span>', released ? 'JNX 2.0</span>' : 'Alpha 0.2c</span>')
    .replace('聊天界面原型', released ? 'JNX 社区' : '聊天隔离测试')
    .replace('</head>', '<link rel="stylesheet" href="/chat-integration.css"><script type="module" src="/chat-app.js"></script></head>');
  add('/chat/', 'text/html; charset=utf-8', chat);
  add('/chat-integration.css', 'text/css; charset=utf-8', readFileSync(resolve(project, 'public/chat.css')));

  async function bundle(entry, path) {
    const result = await build({
    entryPoints: [resolve(project, entry)],
    bundle: true,
    write: false,
    format: path==='/shared/platform.js'?'iife':'esm',
    minifyWhitespace: released,
    logLevel: 'warning',
    define: {
      JNX_LOCAL_API: JSON.stringify(api),
      JNX_MOUNT: JSON.stringify(mount),
      JNX_RELEASED: String(released),
      JNX_LEGACY_CONTRACT: String(legacyContract),
      JNX_MANAGED_SUPABASE: String(managed),
      JNX_AVATAR_ORIGIN: JSON.stringify(imageOrigin),
      JNX_LOCAL_PUBLISHABLE_KEY: JSON.stringify(anonKey),
    },
    });
    add(path, 'text/javascript; charset=utf-8', result.outputFiles[0].text);
  }
  if(released) await bundle('src/platform.js','/shared/platform.js');
  await bundle('src/main.js', '/app.js');
  await bundle('src/chat-entry.js', '/chat-app.js');
  for (const [path, entry] of files) {
    if (!entry.contentType.startsWith('text/html')) continue;
    const content = entry.content.toString().replace(/(?:href|src)="([^"]+\.(?:css|js))(?:\?[^"]*)?"/g, (tag, url) => {
      const assetPath = new URL(url, 'https://jnx.invalid' + mount + path).pathname;
      const asset = files.get(assetPath.slice(mount.length));
      if (!asset) return tag;
      const version = createHash('sha256').update(asset.content).digest('hex').slice(0, 10);
      return tag.replace(/"[^"]+"$/, `"${url}?v=${version}"`);
    });
    files.set(path, { ...entry, content });
  }
  return files;
}
