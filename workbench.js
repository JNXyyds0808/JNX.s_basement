const dialog = document.querySelector('#module-dialog');
const dialogIcon = document.querySelector('#dialog-icon');
const dialogTitle = document.querySelector('#dialog-title');
const dialogSubtitle = document.querySelector('#dialog-subtitle');
const dialogContent = document.querySelector('#dialog-content');

const modules = new Map(moduleGroups.flatMap(group => group.modules.map(module => [module.id, module])));
const panelInfo = {
  pins: { title: '编辑置顶', icon: 'space_dashboard', subtitle: '调整顺序，或移除不常用的模块' },
  scenes: { title: '切换环境', icon: 'graphic_eq', subtitle: '选择背景场景，保留昼夜和动效偏好' },
};

let activePanel = null;
let lastTrigger = null;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setPanelTemplate(template) {
  dialogContent.innerHTML = template;
}

function readPins() { return [...new Set(Jnx.read('pins'))].filter(id => modules.has(id)); }
let pins = readPins();
const pinnedModules = document.querySelector('#pinned-modules');
const emptyPins = document.querySelector('#empty-pins');
const catalogContent = document.querySelector('#catalog-content');
const catalogSearch = document.querySelector('#catalog-search');
const catalogEmpty = document.querySelector('#catalog-empty');
const catalogStatus = document.querySelector('#catalog-status');
const pinStatus = document.querySelector('#pin-status');
const toolbar = document.querySelector('.pin-toolbar');
const editButton = document.querySelector('#manage-pins');
const sortButton = document.querySelector('#sort-pins');
const pinCount = document.querySelector('#pin-count');
const gift = document.querySelector('#reward-shortcut');
let editing = false;
let editorUser = null;
const onCategoryPage = document.body.classList.contains('category-page');
const selectedGroup = onCategoryPage && moduleGroups.find(group =>
  group.id === new URLSearchParams(location.search).get('group'));
if (selectedGroup) {
  document.querySelector('#category-name').textContent = selectedGroup.label;
  document.title = selectedGroup.label + ' · JNX';
  document.querySelector('#category-back').href = Jnx.journey.has() ? Jnx.journey.back() : './#group-' + selectedGroup.id;
  const art = document.querySelector('#category-art');
  art.src = Jnx.route('assets/themes/' + selectedGroup.art + '-640.webp');
  art.hidden = false;
  document.body.style.setProperty('--group-ink', selectedGroup.accent);
}


function icon(name, className = '') {
  const node = element('span', `icon ${className}`);
  setIcon(node, name);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// The journey helper records a validated parent rather than a browser-history offset.
const moduleURL = (target, anchor) => Jnx.journey.link(target, onCategoryPage ? undefined : anchor);
document.querySelectorAll('a[data-journey]').forEach(a => {
  a.href = moduleURL(a.getAttribute('href'), a.closest('.catalog, .footer') ? '#catalog' : '#workbench');
});

function moduleButton(module, className) {
  if (module.route) {
    const link = element('a', className);
    link.href = moduleURL(module.route, className === 'directory-open' ? '#catalog' : '#workbench');
    link.dataset.module = module.id;
    return link;
  }
  const button = element('button', className);
  button.type = 'button';
  button.dataset.module = module.id;
  button.setAttribute('aria-haspopup', 'dialog');
  return button;
}

function renderTheme(card, module) {
  card.classList.add('art-module');
  card.dataset.theme = module.art;

  const trim = element('span', 'art-module__trim');
  trim.setAttribute('aria-hidden', 'true');

  const art = element('picture', 'art-module__art');
  const image = element('img');
  if (['neural', 'folio', 'dialogue'].includes(module.art)) {
    const compact = element('source');
    compact.media = '(max-width: 640px)';
    compact.srcset = Jnx.route(`assets/themes/${module.art}-640.webp`);
    art.append(compact);
    image.src = Jnx.route(`assets/themes/${module.art}.webp`);
  } else {
    card.classList.add('illustrated-pin');
    image.src = Jnx.route(`assets/pins/${module.art}.svg`);
  }
  image.width = 210;
  image.height = 140;
  image.alt = '';
  image.decoding = 'async';
  art.append(image);

  const copy = element('span', 'art-module__copy');
  const action = element('span', 'art-module__action', module.action);
  const arrow = element('span', '', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  action.append(arrow);
  copy.append(element('span', 'module-name', module.title),
    element('span', 'module-description', module.description), action);
  card.append(trim, art, copy);
}

function renderPins() {
  pinCount.textContent = `已置顶 ${pins.length} / ${Jnx.pinLimit}`;
  sortButton.hidden = !editing || !pins.length;
  if (!pinnedModules) return;
  pinnedModules.replaceChildren();
  for (const id of pins.slice(0, Jnx.pinLimit)) {
    const module = modules.get(id);
    const card = moduleButton(module, `module-card ${module.tone}`);
    if (module.art) {
      renderTheme(card, module);
    } else {
      const top = element('span', 'module-top');
      top.append(icon(module.icon, 'module-icon'), icon('arrow_outward', 'module-arrow'));
      card.append(top, element('span', 'module-name', module.title), element('span', 'module-description', module.description));
    }
    pinnedModules.append(card);
  }
  emptyPins.hidden = pins.length > 0;
}

function syncPinButton(button) {
  button.hidden = !editing;
  const isPinned = pins.includes(button.dataset.pin);
  const title = modules.get(button.dataset.pin).title;
  button.setAttribute('aria-pressed', String(isPinned));
  button.setAttribute('aria-label', isPinned ? `取消置顶${title}` : `置顶${title}`);
  setIcon(button.querySelector('.icon'), isPinned ? 'check' : 'add');
  const full = !isPinned && pins.length >= Jnx.pinLimit;
  button.title = full ? '置顶已满，请先取消一项' : isPinned ? '取消置顶' : '置顶模块';
  button.setAttribute('aria-disabled', String(full));
}

let statusTimer;
function tellPinStatus(text) {
  clearTimeout(statusTimer);
  pinStatus.textContent = text;
  statusTimer = setTimeout(() => { pinStatus.textContent = ''; }, 2700);
}

function setPins(next, message, status = pinStatus) {
  if (!editing || !editorUser || editorUser !== Jnx.account().userId) return;
  pins = next;
  const saved = Jnx.write('pins', pins);
  renderPins();
  catalogContent.querySelectorAll('[data-pin]').forEach(syncPinButton);
  const detail = saved ? message : message + ' 仅在当前页面生效。';
  if (status === pinStatus) tellPinStatus(detail);
  else status.textContent = detail;
}

function moduleRow(module) {
  const item = element('li', `directory-item ${module.tone}`);
  const open = moduleButton(module, 'directory-open');
  const copy = element('span', 'directory-copy');
  copy.append(element('span', 'directory-name', module.title), element('span', 'directory-description', module.description));
  const glyph = element('span', 'directory-glyph');
  const symbols = { community: 'forum', archive: 'book', profile: 'user', members: 'people', activity: 'clock' };
  setIcon(glyph, symbols[module.id] ?? module.icon);
  open.append(glyph, copy);
  const pin = element('button', 'icon-button pin-button');
  pin.type = 'button';
  pin.dataset.pin = module.id;
  pin.append(icon('add'));
  syncPinButton(pin);
  pin.addEventListener('click', () => {
    if (!editing || !editorUser || editorUser !== Jnx.account().userId) return;
    pins = readPins();
    const pinned = pins.includes(module.id);
    if (!pinned && pins.length >= Jnx.pinLimit) {
      tellPinStatus('置顶已满，请先取消一项。');
      return;
    }
    setPins(
      pinned ? pins.filter(id => id !== module.id) : [...pins, module.id],
      pinned ? `已取消置顶${module.title}。` : `已置顶${module.title}。`
    );
  });
  item.append(open, pin);
  return item;
}

// Keep native horizontal scroll and normal vertical page gestures.
function horizontalList(list,heading,label) {
  list.classList.add('swipe-list');
  list.tabIndex=0;
  list.setAttribute('aria-label',label+'，可左右滑动浏览');
  const controls=element('div','browse-group');
  const arrows=[-1,1].map(direction=>{
    const button=element('button','browse-arrow');
    button.type='button';
    button.setAttribute('aria-label',label+(direction<0?'，向左浏览':'，向右浏览'));
    button.innerHTML=lineIcon('next');
    button.onclick=()=>list.scrollBy({left:direction*(list.children[1].offsetLeft-list.children[0].offsetLeft),
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    return button;
  });
  controls.append(...arrows,heading.querySelector('.expand-group'));
  heading.append(controls);
  function refresh(){
    const max=list.scrollWidth-list.clientWidth;
    arrows[0].disabled=list.scrollLeft<2;
    arrows[1].disabled=max-list.scrollLeft<2;
    arrows.forEach(btn=>btn.hidden=max<=2);
  }
  list.addEventListener('scroll',refresh,{passive:true});
  new ResizeObserver(refresh).observe(list);
}

function renderCatalog(announce = false) {
  const query = catalogSearch.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  catalogContent.replaceChildren();
  let count = 0;
  for (const group of moduleGroups) {
    if (selectedGroup && selectedGroup.id !== group.id) continue;
    const matches = group.modules.filter(module => {
      const label = `${module.title} ${module.description} ${module.keywords ?? ''} ${group.label}`.toLocaleLowerCase();
      return query.every(term => label.includes(term));
    });
    if (!matches.length) continue;
    count += matches.length;
    const section = element('section', 'directory-group');
    const heading = element('div', 'directory-heading');
    const title = element('h3', '', group.label);
    title.id = `group-${group.id}`;
    section.setAttribute('aria-labelledby', title.id);
    section.style.setProperty('--group-ink', group.accent);
    if (!selectedGroup) {
      heading.append(title);
      if (!onCategoryPage) {
        const more = element('a', 'expand-group', '展开更多');
        more.setAttribute('aria-label', group.label + '，展开更多');
        more.href = moduleURL('category.html?group=' + encodeURIComponent(group.id), '#catalog');
        more.insertAdjacentHTML('beforeend', lineIcon('next'));
        heading.append(more);
      }
      section.append(heading);
    } else {
      section.setAttribute('aria-labelledby', 'category-name');
    }
    const list = element('ul', 'directory-grid');
    list.append(...matches.map(moduleRow));
    if (!onCategoryPage && !query.length && matches.length>2) horizontalList(list, heading, group.label);
    section.append(list);
    catalogContent.append(section);
  }
  catalogEmpty.hidden = count > 0;
  if (announce) catalogStatus.textContent = `${count} 个匹配的模块。`;
}

catalogSearch.addEventListener('input', () => renderCatalog(true));

function editorAction(symbol, label, action) {
  const button = element('button', 'icon-button');
  button.type = 'button';
  button.dataset.action = action;
  button.append(icon(symbol));
  button.setAttribute('aria-label', label);
  button.title = label;
  return button;
}

function setupPins() {
  const list = element('ol', 'pin-editor');
  const status = element('p', 'dialog-result pin-editor-status');
  status.setAttribute('role', 'status');
  const catalogLink = element('a', 'quiet-button', '从目录添加模块');
  if (onCategoryPage) {
    catalogLink.href = '#catalog-content';
    catalogLink.onclick = () => { lastTrigger = null; dialog.close(); };
  } else {
    catalogLink.href = '#catalog';
    catalogLink.dataset.nav = 'catalog';
  }

  function render(focusId, focusAction) {
    list.replaceChildren();
    if (!pins.length) {
      list.append(element('li', 'pin-editor-empty', '还没有置顶模块。'));
    }
    let nextFocus = null;
    pins.forEach((id, index) => {
      const module = modules.get(id);
      const row = element('li', `pin-editor-row ${module.tone}`);
      const label = element('span', 'pin-editor-name', module.title);
      const up = editorAction('arrow_upward', `上移${module.title}`, 'up');
      const down = editorAction('arrow_downward', `下移${module.title}`, 'down');
      const remove = editorAction('close', `取消置顶${module.title}`, 'remove');
      up.disabled = index === 0;
      down.disabled = index === pins.length - 1;
      function move(direction, button) {
        const next = [...pins];
        next.splice(index, 1);
        next.splice(index + direction, 0, id);
        setPins(next, `已移动${module.title}。`, status);
        render(id, button.dataset.action);
      }
      up.addEventListener('click', () => move(-1, up));
      down.addEventListener('click', () => move(1, down));
      remove.addEventListener('click', () => {
        const next = pins.filter(key => key !== id);
        setPins(next, `已取消置顶${module.title}。`, status);
        render(next[Math.min(index, next.length - 1)], 'remove');
        if (!next.length) catalogLink.focus();
      });
      const controls = element('div', 'pin-editor-actions');
      controls.append(up, down, remove);
      row.append(icon(module.icon, 'module-icon'), label, controls);
      list.append(row);
      if (id === focusId) {
        nextFocus = [up, down, remove].find(button => button.dataset.action === focusAction && !button.disabled)
          ?? [up, down, remove].find(button => !button.disabled);
      }
    });
    nextFocus?.focus();
  }

  const actions = element('div', 'dialog-actions');
  actions.append(catalogLink);
  dialogContent.replaceChildren(list, actions, status);
  render();
}

const panels = {
  scenes: () => setupScenes(),
  pins: setupPins,
};

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-module]');
  if (!button) return;
  const key = button.dataset.module;
  const info = modules.get(key) ?? panelInfo[key];
  if (!info) return;
  if (!dialog.open) lastTrigger = button;
  activePanel = key;
  dialog.dataset.panel = key;
  dialogIcon.className = `module-icon icon ${info.tone ?? ''}`;
  setIcon(dialogIcon, info.icon);
  dialogTitle.textContent = info.title;
  dialogSubtitle.textContent = info.subtitle ?? '目录示例';
  const setup = panels[info.panel ?? key];
  if (key === 'pins' && (!editing || !Jnx.account().userId)) return;
  if (setup) setup();
  else dialogContent.replaceChildren(element('p', 'dialog-note', info.example));
  if (!dialog.open) dialog.showModal();
  document.querySelector('#dialog-close').focus();
});

document.querySelector('#dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => {
  activePanel = null;
  lastTrigger?.focus({ preventScroll: true });
});
function setEditing(enabled) {
  editing = Boolean(enabled && editorUser && editorUser === Jnx.account().userId);
  document.body.classList.toggle('editing-pins', editing);
  toolbar.hidden = editButton.hidden = !editorUser;
  editButton.setAttribute('aria-pressed', String(editing));
  editButton.lastElementChild.textContent = editing ? '完成' : '编辑置顶';
  setIcon(editButton.querySelector('.icon'), editing ? 'check' : 'edit');
  pinCount.hidden = !editing;
  sortButton.hidden = !editing || !pins.length;
  catalogContent.querySelectorAll('[data-pin]').forEach(syncPinButton);
  if (!editing && dialog.open && activePanel === 'pins') dialog.close();
}
editButton.onclick = () => setEditing(!editing);
document.addEventListener('keydown', event => {
  if (!editing || event.key !== 'Escape' || dialog.open || document.activeElement === catalogSearch) return;
  setEditing(false);
  editButton.focus({ preventScroll: true });
});

function paintGift(unclaimed) {
  const badge = gift.querySelector('.reward-badge');
  const count = Math.max(0, Math.floor(Number(unclaimed) || 0));
  badge.hidden = count === 0;
  badge.textContent = count > 99 ? '99+' : String(count);
  gift.title = count ? `积分中心，有 ${count} 份奖励待领取` : '积分中心';
  gift.setAttribute('aria-label', gift.title);
}
let rewardRevision = 0;
async function refreshGift() {
  if (!gift || !editorUser || !Jnx.six) return;
  const revision = ++rewardRevision;
  try {
    const data = await Jnx.six.call('summary', {});
    if (revision === rewardRevision && editorUser === Jnx.account().userId) paintGift(data.unclaimed);
  } catch { /* Keep the shortcut usable if the summary is temporarily unavailable. */ }
}
if (gift) {
  document.addEventListener('jnx:rewards', event => {
    if (!editorUser || editorUser !== Jnx.account().userId) return;
    ++rewardRevision;
    paintGift(event.detail.unclaimed);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGift(); });
}
function syncWorkspace() {
  const user = Jnx.account().userId || null;
  if (editorUser !== user) {
    editorUser = user;
    setEditing(false);
    if (gift) {
      ++rewardRevision;
      gift.hidden = !user;
      paintGift(0);
      refreshGift();
    }
  }
  pins = readPins();
  renderPins();
  catalogContent.querySelectorAll('[data-pin]').forEach(syncPinButton);
  if (editing && activePanel === 'pins') setupPins();
}
renderCatalog();
syncWorkspace();
Jnx.watch(['pins'], syncWorkspace);
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  setEditing(false);
  syncWorkspace();
  refreshGift();
});
if (!onCategoryPage && location.hash.startsWith('#group-')) {
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
