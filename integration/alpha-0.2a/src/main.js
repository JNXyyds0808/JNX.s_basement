import { createClient } from '@supabase/supabase-js';
import { createSessionStore } from './session.js';

const routes = { '/': '账号与会话', '/chat/': '聊天账号检查', '/profile/': '个人资料', '/settings/': '账号设置' };
const select = (id) => document.getElementById(id);
const current = location.pathname;
select('page-title').textContent = routes[current];
document.querySelector(`nav a[href="${current}"]`).setAttribute('aria-current', 'page');

const form = select('login');
const sessionPanel = select('session');
const logout = select('logout');
const retry = select('retry');
const notice = select('notice');
const details = select('details');
const statusText = {
  loading: '正在确认会话…',
  guest: '当前为访客',
  expired: '会话已失效，请重新登录。',
  unavailable: '暂时无法验证会话，请重试。',
  ready: '已登录',
};

function render(state) {
  document.body.dataset.session = state.status;
  select('status').textContent = statusText[state.status];
  form.hidden = !['guest', 'expired'].includes(state.status);
  sessionPanel.hidden = state.status !== 'ready';
  retry.hidden = state.status !== 'unavailable' && !(state.status === 'ready' &&
    (state.profileUnavailable || state.permission === 'unavailable'));
  logout.hidden = !['ready', 'unavailable', 'expired'].includes(state.status);
  select('display-name').textContent = state.profile?.display_name || state.profile?.username || '资料暂不可用';
  select('username-view').textContent = state.profile?.username || '';
  const permissionText = { admin: '公告管理员', member: '普通成员', unavailable: '权限检查暂不可用' };
  select('permission').textContent = permissionText[state.permission] || '';
  details.hidden = state.status !== 'ready' || current !== '/profile/';
  select('profile-name').textContent = state.profile?.display_name || '资料暂不可用';
  select('account-id').textContent = state.userId || '';
}

const client = createClient(JNX_LOCAL_API, JNX_LOCAL_PUBLISHABLE_KEY, {
  auth: { storageKey: 'jnx-alpha-02a-local-auth', detectSessionInUrl: false },
});
render({ status: 'loading' });
const store = createSessionStore(client, render);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = select('login-submit');
  button.disabled = true;
  notice.textContent = '';
  const result = await store.signIn(select('username').value, select('password').value);
  select('password').value = '';
  notice.textContent = result || '';
  button.disabled = false;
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
