import {trackActivity} from './heartbeat.js';
import { createClient } from '@supabase/supabase-js';
import {communityApi} from './six.js';
import { createSessionStore } from './session.js';
import { avatarSource, readProfile, updateAvatar, updateText } from './profile.js';
import { getAppearance, getPins, modules, scenes, setAppearance, setPins } from './preferences.js';

const element = (id) => document.getElementById(id);
const route = (path) => JNX_MOUNT + path;
const current = location.pathname.slice(JNX_MOUNT.length);
const page = { '/': 'home', '/chat/': 'chat', '/profile/': 'profile', '/settings/': 'settings' }[current];
const statusText = {
  loading: '正在确认会话…', guest: '当前为访客', expired: '会话已失效，请重新登录。',
  unavailable: '暂时无法验证会话，请重试。', ready: '已登录',
};
const client = createClient(JNX_LOCAL_API, JNX_LOCAL_PUBLISHABLE_KEY, {
  auth: { ...(JNX_LEGACY_CONTRACT ? {} : { storageKey: 'jnx-alpha-02c-local-auth' }), detectSessionInUrl: false },
});
const login = element('login');
const logout = element('logout');
const retry = element('retry');
const notice = element('notice');
const feedback = element('settings-feedback');
let session = { status: 'loading' };
let unmountMoments;
if (JNX_RELEASED) Object.assign(window.Jnx ||= {},{account:()=>session,six:communityApi(client,()=>session)});
let displayedForm;
let profileRevision = 0;
let editAction;

document.body.dataset.page = page;
document.querySelector(`nav a[href="${route(current)}"]`).setAttribute('aria-current', 'page');
if (page === 'chat') element('page-title').textContent = '聊天账号检查';

function paintAvatar(profile, imageId, initialId) {
  const image = element(imageId);
  const initial = element(initialId);
  const source = profile ? avatarSource(profile) : '';
  initial.textContent = (profile?.display_name || profile?.username || '?').slice(0, 1).toUpperCase();
  initial.hidden = Boolean(source);
  image.hidden = !source;
  if (source) image.src = source;
  else image.removeAttribute('src');
  image.onerror = () => {
    image.hidden = true;
    initial.hidden = false;
  };
}

function showProfile(profile, mine, emptyMessage = '资料暂不可用。') {
  unmountMoments?.();unmountMoments=undefined;
  if(profile && page==='profile' && window.JnxMoments){
    unmountMoments=window.JnxMoments.mountProfile(element('profile-moments'),profile.id||session.userId);
  }
  const dm=element('profile-dm');
  if(dm){
    dm.hidden=!profile||mine;
    dm.onclick=null;
    if(profile&&!mine)dm.onclick=async()=>{
      dm.disabled=true;
      try{
        const user=session.userId;
        const {data,error}=await client.rpc('jnx2_chat_open_dm',{p_peer:profile.id});
        if(error||!data)throw Error();
        if(user===session.userId)location.assign(window.Jnx?.journey?.link('chat/?room='+encodeURIComponent(data))||route('/chat/?room='+encodeURIComponent(data)));
      }catch{dm.textContent='发送失败，点此重试';}
      finally{dm.disabled=false;}
    };
  }
  element('profile-identity').hidden = !profile;
  element('profile-status').hidden = Boolean(profile);
  element('profile-status').textContent = profile ? '' : emptyMessage;
  if (!profile) return;
  element('profile-title').textContent = profile.display_name;
  element('profile-handle').textContent = '@' + profile.username;
  element('profile-bio').textContent = profile.bio || '还没有填写个性签名。';
  element('profile-actions').hidden = !mine;
  paintAvatar(profile, 'profile-avatar', 'profile-initial');
}

function renderProfile(state) {
  const request = ++profileRevision;
  const params=new URLSearchParams(location.search);
  const target=params.get('member');
  const back=element('profile-back');
  if(back && window.Jnx?.journey?.has())Jnx.journey.parent(back);
  else if(back && params.has('from')){
    const chat=params.get('from')==='chat';
    const backParams=new URLSearchParams();
    for(const key of ['q','sort','source'])if(params.has(key))backParams.set(key,params.get(key));
    back.href=route(chat?'/chat/':'/members.html?'+backParams);
    back.textContent=chat?'返回聊天':'返回成员目录';
  }
  if (!target || target === state.userId) {
    showProfile(state.profile, true);
    return;
  }
  if (!/^[0-9a-f-]{36}$/.test(target)) {
    showProfile(null, false, '未找到该成员。');
    return;
  }
  showProfile(null, false, '正在读取资料…');
  readProfile(client, target).then(({ data, error }) => {
    if (request === profileRevision) showProfile(data, false, error ? '资料暂不可用。' : '未找到该成员。');
  }, () => {
    if (request === profileRevision) showProfile(null, false);
  });
}

const heartbeat=trackActivity(client);
function render(state) {
  if(JNX_RELEASED) heartbeat(state);
  const changingUser=session.userId!==state.userId;
  session = state;
  if (changingUser && element('set-password')){
    element('set-password').reset();
    element('password-feedback').textContent='';
    element('password-settings').open=false;
  }
  const ready = state.status === 'ready';
  const showHome = page === 'home' && (ready || JNX_RELEASED);
  if (JNX_RELEASED && page === 'home') {
    element('welcome').textContent = ready && state.profile ? '欢迎回来，' + state.profile.display_name : '欢迎来到基地';
  }
  document.body.dataset.session = state.status;
  element('gate').hidden = ready && page !== 'chat';
  element('status').textContent = statusText[state.status];
  login.hidden = !['guest', 'expired'].includes(state.status);
  element('session').hidden = !ready;
  logout.hidden = !['ready', 'unavailable', 'expired'].includes(state.status);
  retry.hidden = state.status !== 'unavailable' && !(ready && (state.profileUnavailable || state.permission === 'unavailable'));
  element('display-name').textContent = state.profile?.display_name || '资料暂不可用';
  element('username-view').textContent = state.profile?.username || '';
  element('permission').textContent = { admin: '公告管理员', member: '普通成员', unavailable: '权限检查暂不可用' }[state.permission] || '';
  element('home').hidden = !showHome;
  for (const view of ['profile', 'settings']) element(view).hidden = !ready || page !== view;
  if (showHome) renderPins();
  if (!ready) {
    ++profileRevision;
    unmountMoments?.();unmountMoments=undefined;
    if (state.status !== 'loading') {
      displayedForm = undefined;
      element('edit-profile').reset();
      element('edit-avatar').reset();
      feedback.textContent = '';
    }
    return;
  }
  if (page === 'home' && !JNX_RELEASED) {
    element('welcome').textContent = state.profile ? '欢迎回来，' + state.profile.display_name : '欢迎回到基地';
  }
  if (page === 'profile') renderProfile(state);
  if (page === 'settings') {
    paintAvatar(state.profile, 'settings-avatar', 'settings-initial');
    element('settings-name').textContent = state.profile?.display_name || '我的主页';
    element('missing-profile').hidden = Boolean(state.profile);
    element('profile-forms').hidden = !state.profile;
    if (element('set-password')) {
      element('password-username').value=state.profile?.username || '';
      element('password-hint').textContent=state.needsPassword
        ?'这是临时账号。设置密码后，可用当前用户名在其他设备登录，资料和记录会保留。'
        :'可用当前用户名和新密码重新登录。修改密码可能会使其他设备需要重新登录。';
      if(state.needsPassword)element('password-settings').open=true;
    }
    const formKey = JSON.stringify([state.userId, state.profile?.display_name, state.profile?.bio]);
    if (displayedForm !== formKey) {
      element('edit-name').value = state.profile?.display_name ?? '';
      element('edit-bio').value = state.profile?.bio ?? '';
      displayedForm = formKey;
    }
    showCategory();
  }
}

function applyAppearance() {
  const prefs = getAppearance();
  document.body.dataset.scenery = prefs.environment;
  document.body.dataset.scene = prefs.night ? 'night' : 'dusk';
  document.body.dataset.motion = prefs.still ? 'still' : 'live';
  element('home-scene').textContent = scenes[prefs.environment].title;
  element('home-motion').textContent = prefs.still ? '播放动效' : '暂停动效';
  element('night-switch').setAttribute('aria-checked', String(prefs.night));
  element('motion-switch').setAttribute('aria-checked', String(prefs.still));
  for (const choice of element('scene-choices').children) {
    choice.setAttribute('aria-pressed', String(choice.dataset.scene === prefs.environment));
  }
}

function updateAppearance(partial) {
  const saved = setAppearance({ ...getAppearance(), ...partial });
  applyAppearance();
  feedback.textContent = saved ? '外观已保存' : '外观已更新，当前浏览器无法保存。';
}

for (const [id, scene] of Object.entries(scenes)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'env-choice';
  button.dataset.scene = id;
  const image = document.createElement('img');
  image.alt = '';
  image.src = route('/assets/' + scene.file);
  const caption = document.createElement('span');
  caption.className = 'env-caption';
  caption.textContent = scene.title;
  button.append(image, caption);
  button.onclick = () => updateAppearance({ environment: id });
  element('scene-choices').append(button);
}
element('night-switch').onclick = () => updateAppearance({ night: !getAppearance().night });
element('motion-switch').onclick = element('home-motion').onclick = () => updateAppearance({ still: !getAppearance().still });

function button(label, action, disabled = false) {
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'button subtle';
  item.textContent = label;
  item.disabled = disabled;
  item.onclick = action;
  return item;
}

function renderPins(focusIndex) {
  const userId = session.userId;
  const pins = getPins(userId);
  const persist = (next, index) => {
    if (session.status !== 'ready' || session.userId !== userId) return;
    const saved = setPins(userId, next);
    renderPins(index);
    feedback.textContent = saved ? '置顶已保存' : '置顶已更新，当前浏览器无法保存。';
  };
  const tiles = pins.map((id) => {
    const oldModules = JNX_RELEASED ? { code: '/ai/', archive: '/archive.html', journal: '/legacy.html?tool=journal',
      community: '/chat/', members: '/members.html', activity: '/hub/#updates', games: '/legacy.html?tool=games', points: '/points/', moments:'/moments/',
      studio:'/hub/', practice:'/hub/#lab', contribute:'/hub/#contribute', desk:'/hub/#desk' } : {};
    const url = { ...oldModules, profile: '/profile/', settings: '/settings/' }[id];
    const tile = document.createElement(url ? 'a' : 'div');
    if (url) tile.href = window.Jnx?.journey?.link(url.slice(1))||route(url);
    tile.className = 'integration-pin';
    tile.dataset.pinId = id;
    tile.textContent = modules[id];
    if (!url) {
      const state = document.createElement('small');
      state.textContent = '待接入';
      tile.append(state);
    }
    return tile;
  });
  const rows = pins.map((id, index) => {
    const row = document.createElement('li');
    row.className = 'pin-row';
    const label = document.createElement('span');
    label.textContent = modules[id];
    label.className = 'pin-label';
    const actions = document.createElement('div');
    actions.className = 'pin-actions';
    const move = (delta) => {
      const next = pins.slice();
      const target = index + delta;
      [next[index], next[target]] = [next[target], next[index]];
      persist(next, target);
    };
    actions.append(button('上移', () => move(-1), index === 0),
      button('下移', () => move(1), index === pins.length - 1),
      button('取消置顶', () => persist(pins.filter((pin) => pin !== id), index)));
    row.append(label, actions);
    return row;
  });
  const additions = Object.entries(modules).filter(([id]) => !pins.includes(id)).map(([id, title]) =>
    button('添加' + title, () => persist([...pins, id], pins.length)));
  const empty = document.createElement('p');
  empty.textContent = '暂无置顶模块';
  const full = document.createElement('p');
  full.className = 'form-info';
  full.textContent = '置顶已满，可先取消一项。';
  element('home-pins').replaceChildren(...(tiles.length ? tiles : [empty]));
  element('pin-list').replaceChildren(...rows);
  element('pin-options').replaceChildren(...(pins.length < 4 ? additions : [full]));
  if (focusIndex !== undefined) {
    (rows[Math.min(focusIndex, rows.length - 1)]?.querySelector('button:not(:disabled)') ??
      element('pin-options').querySelector('button'))?.focus({ preventScroll: true });
  }
}

function showCategory() {
  const valid = ['account', 'appearance', 'pins'];
  const hash = location.hash.slice(1);
  const active = valid.includes(hash) ? hash : 'account';
  for (const id of valid) {
    element(id + '-panel').hidden = active !== id;
    const link = document.querySelector('.settings-nav a[href="#' + id + '"]');
    if (active === id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (active === 'pins' && session.status === 'ready') renderPins();
  if(hash==='password-settings' && page==='settings' && session.status==='ready' && element(hash)){
    element(hash).open=true;
    requestAnimationFrame(()=>element(hash).scrollIntoView({block:'start'}));
  }
}
window.addEventListener('hashchange', () => { feedback.textContent = ''; showCategory(); });
window.addEventListener('storage', (event) => {
  if (event.key === 'jnx-alpha-02c:appearance') applyAppearance();
  if (event.key === 'jnx-alpha-02c:pins:' + session.userId) renderPins();
});

const store = createSessionStore(client, render);
element('set-password')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const old=session.userId;
  if (!old || session.status!=='ready')return;
  const form=e.currentTarget;
  const button=form.querySelector('button');
  const note=element('password-feedback');
  if(button.disabled)return;
  if(element('new-password').value!==element('confirm-new-password').value){
    note.textContent='两次输入的密码不一致。';return;
  }
  button.disabled=true;
  note.textContent='正在保存…';
  try{
    const error=await store.setPassword(element('new-password').value);
    if(old===session.userId)note.textContent=error||'密码已保存。下次可用用户名和新密码登录。';
  } finally {
    button.disabled=false;
    form.reset();
  }
});
render(session);
applyAppearance();

login.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = element('login-submit');
  submit.disabled = true;
  notice.textContent = '';
  const result = await store.signIn(element('username').value, element('password').value);
  element('password').value = '';
  notice.textContent = result || '';
  submit.disabled = false;
});
logout.addEventListener('click', async () => {
  logout.disabled = true;
  notice.textContent = (await store.signOut()) || '';
  logout.disabled = false;
});
retry.addEventListener('click', () => {
  notice.textContent = '';
  store.retry();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) store.retry();
});

async function edit(event, action, submit) {
  event.preventDefault();
  const original = session.profile;
  if (session.status !== 'ready' || !original || editAction) return;
  editAction = action;
  submit.disabled = true;
  feedback.textContent = '正在保存…';
  try {
    const result = await action(original);
    if (session.userId !== original.id) return;
    if (result.profile) store.acceptProfile(result.profile);
    feedback.textContent = result.message ?? '已保存';
  } catch {
    if (session.userId === original.id) feedback.textContent = '保存失败，请重试。';
  } finally {
    editAction = undefined;
    submit.disabled = false;
  }
}
element('edit-profile').addEventListener('submit', (event) => edit(event, async (original) => {
  const name = element('edit-name').value.trim();
  if (!name) return { message: '请填写显示名称。' };
  const result = await updateText(client, original.id, name, element('edit-bio').value);
  return result.data ? { profile: result.data, message: '资料已保存' } : { message: '资料未保存，请重试。' };
}, element('save-profile')));
element('edit-avatar').addEventListener('submit', (event) => edit(event, async (original) => {
  const result = await updateAvatar(client, original, element('avatar-file').files[0]);
  if (result.profile) element('edit-avatar').reset();
  return result;
}, element('save-avatar')));
