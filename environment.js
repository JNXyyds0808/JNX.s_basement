const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const environment = document.querySelector('#environment');
const sceneName = document.querySelector('#scene-name');
const sceneMode = document.querySelector('#scene-mode');
const sceneMotion = document.querySelector('#scene-motion');
const savedPreferences = Jnx.read('environment');
const preferences = {
  environment: 'lake',
  night: savedPreferences.night === true,
  still: reducedMotion.matches || savedPreferences.still === true,
};
let prefersManualMotion = typeof savedPreferences.still === 'boolean';
function syncEnvironment(save = false) {
  const scene = environments[preferences.environment];
  document.body.dataset.scenery = preferences.environment;
  document.body.dataset.scene = preferences.night ? 'night' : 'dusk';
  document.body.dataset.motion = preferences.still ? 'still' : 'live';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue('--base-color').trim();
  sceneName.textContent = preferences.night ? scene.night : scene.dusk;
  syncControl(sceneMode, preferences.night, preferences.night ? '切换暮色' : '切换夜色', preferences.night ? 'light_mode' : 'dark_mode');
  syncControl(sceneMotion, preferences.still, preferences.still ? '播放动效' : '暂停动效', preferences.still ? 'play_arrow' : 'pause');
  if (preferences.still) setPan(0, 0);
  if (activeImage) weather.sync(preferences, activeImage);
  if (save) {
    return Jnx.write('environment', {
      environment: preferences.environment,
      night: preferences.night,
      ...(prefersManualMotion ? { still: preferences.still } : {}),
    });
  }
}

let sceneRequest = 0;
const landscapeSlots = [...environment.querySelectorAll('.landscape')];
const weather = createWeather(document.getElementById('weather'));
let activeImage;

const largeDisplay = matchMedia('(min-width:1680px), (min-width: 1000px) and (min-resolution: 1.5dppx)');
function wantsLargeImage() {
  return largeDisplay.matches && !navigator.connection?.saveData;
}
async function loadScene(id) {
  const image = new Image();
  const scene = environments[id];
  if (wantsLargeImage()) {
    image.src = scene.largeImage;
    try {
      await image.decode();
      return image;
    } catch {
      // Keep the same scene at standard density if the large response is unavailable.
    }
  }
  image.src = scene.image;
  await image.decode();
  return image;
}

async function changeEnvironment(id, save = true, reload = false) {
  if (!Object.hasOwn(environments, id)) return;
  const request = ++sceneRequest;
  const panel = activePanel === 'scenes' ? dialogContent.querySelector('.scene-options') : null;
  const status = panel?.querySelector('[role="status"]');
  panel?.removeAttribute('aria-busy');
  if (!reload && id === preferences.environment && activeImage) {
    if (status) status.textContent = '';
    return;
  }
  panel?.setAttribute('aria-busy', 'true');
  if (status) status.textContent = '正在加载场景…';
  try {
    const image = await loadScene(id);
    if (request !== sceneRequest) return;
    activeImage = image;
    const current = landscapeSlots.find(slot => slot.classList.contains('active'));
    if (id === preferences.environment) {
      current.style.backgroundImage = 'url("' + image.src + '")';
      weather.sync(preferences, activeImage);
      if (status) status.textContent = '';
      return;
    }
    const next = landscapeSlots.find(slot => slot !== current);
    next.dataset.landscape = id;
    next.style.backgroundImage = 'url("' + image.src + '")';
    current.classList.remove('active');
    next.classList.add('active');
    preferences.environment = id;
    const saved = syncEnvironment(save);
    if (activePanel === 'scenes') {
      for (const button of dialogContent.querySelectorAll('[data-environment]')) {
        button.setAttribute('aria-pressed', String(button.dataset.environment === id));
      }
    }
    if (status) status.textContent = saved === false ? '已切换，当前浏览器未允许保存偏好。' : `已切换至${environments[id].title}。`;
  } catch {
    if (request !== sceneRequest) return;
    if (status) status.textContent = '场景暂时无法加载，请重试。';
    if (!activeImage && id !== 'lake') void changeEnvironment('lake', false);
  } finally {
    if (request === sceneRequest) panel?.removeAttribute('aria-busy');
  }
}

largeDisplay.addEventListener('change', () => {
  if (wantsLargeImage() && activeImage && !activeImage.src.endsWith('-uhd.webp')
    && !dialogContent.querySelector('[aria-busy="true"]')) {
    void changeEnvironment(preferences.environment, false, true);
  }
});

function syncControl(button, pressed, label, icon) {
  button.setAttribute('aria-pressed', String(pressed));
  button.setAttribute('aria-label', label);
  button.title = label;
  button.querySelector('.icon').textContent = icon;
}

function toggleNight() {
  preferences.night = !preferences.night;
  syncEnvironment(true);
}

function toggleMotion() {
  prefersManualMotion = true;
  preferences.still = !preferences.still;
  syncEnvironment(true);
}

sceneMode.addEventListener('click', toggleNight);
sceneMotion.addEventListener('click', toggleMotion);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches || !prefersManualMotion || Jnx.read('environment').still !== true) {
    preferences.still = reducedMotion.matches;
    syncEnvironment();
  }
});

function setPan(x, y) {
  environment.style.setProperty('--pan-x', `${x}px`);
  environment.style.setProperty('--pan-y', `${y}px`);
}

let frame = 0;
document.addEventListener('pointermove', event => {
  if (preferences.still || reducedMotion.matches || !finePointer.matches || frame) return;
  frame = requestAnimationFrame(() => {
    if (!preferences.still) setPan((event.clientX / innerWidth - .5) * 16, (event.clientY / innerHeight - .5) * 10);
    frame = 0;
  });
});

document.documentElement.addEventListener('pointerleave', () => setPan(0, 0));

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-nav], .skip-link');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const hash = link.getAttribute('href');
  if (dialog.open) {
    lastTrigger = null;
    dialog.close();
  }
  if (hash === '#overview') {
    event.preventDefault();
    if (location.hash !== '#overview') history.pushState(null, '', '#overview');
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  } else {
    requestAnimationFrame(() => document.querySelector(`${hash}-title`)?.focus({ preventScroll: true }));
  }
});

function setupScenes() {
  const options = element('div', 'scene-options');
  for (const [id, scene] of Object.entries(environments)) {
    const button = element('button', 'scene-option');
    button.type = 'button';
    button.dataset.environment = id;
    button.setAttribute('aria-pressed', String(preferences.environment === id));
    const thumbnail = element('img', 'scene-thumbnail');
    thumbnail.src = scene.thumbnail;
    thumbnail.alt = '';
    thumbnail.decoding = 'async';
    button.append(thumbnail, element('span', '', scene.title));
    button.addEventListener('click', () => void changeEnvironment(id));
    options.append(button);
  }
  const status = element('p', 'scene-status');
  status.setAttribute('role', 'status');
  options.append(status);
  dialogContent.replaceChildren(options);
}

document.addEventListener('DOMContentLoaded', () => {
  syncEnvironment();
  void changeEnvironment(Object.hasOwn(environments, savedPreferences.environment) ? savedPreferences.environment : 'lake', false);
});
Jnx.watch(['environment'], () => {
  const next = Jnx.read('environment');
  prefersManualMotion = typeof next.still === 'boolean';
  preferences.still = reducedMotion.matches || next.still === true;
  preferences.night = next.night === true;
  syncEnvironment();
  void changeEnvironment(Object.hasOwn(environments, next.environment) ? next.environment : 'lake', false);
});
