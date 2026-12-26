import {trackActivity} from './heartbeat.js';
import { createClient } from '@supabase/supabase-js';
import { createSessionStore } from './session.js';
import { mountChat } from './chat.js';

const get = (id) => document.getElementById(id);
const client = createClient(JNX_LOCAL_API, JNX_LOCAL_PUBLISHABLE_KEY, {
  auth: { ...(JNX_LEGACY_CONTRACT ? {} : { storageKey: 'jnx-alpha-02c-local-auth' }), detectSessionInUrl: false },
});
let screen;
let screenUser;
const layout = document.querySelector('.chat-layout');
get('page-title').textContent = 'JNX 社区';
const heartbeat=trackActivity(client);
const store = createSessionStore(client, (state) => {
  if(JNX_RELEASED) heartbeat(state);
  const ready = state.status === 'ready';
  layout.hidden = !ready;
  get('gate').hidden = ready;
  get('login').hidden = !['guest', 'expired'].includes(state.status);
  get('logout').hidden = !ready;
  get('retry').hidden = state.status !== 'unavailable';
  get('status').textContent = ({
    loading: '正在确认会话…', guest: '请登录后进入聊天', expired: '会话已失效，请重新登录。',
    unavailable: '暂时无法验证会话。', ready: '',
  })[state.status];
  if (state.status !== 'loading' && (!ready || state.userId !== screenUser)) {
    screen?.dispose();
    screen = null;
    screenUser = null;
  }
  if (ready && !screen) {
    screenUser = state.userId;
    screen = mountChat(client, state);
  }
});
get('login').onsubmit = async (event) => {
  event.preventDefault();
  const submit = get('login-submit');
  submit.disabled = true;
  get('notice').textContent = (await store.signIn(get('username').value, get('password').value)) ?? '';
  get('password').value = '';
  submit.disabled = false;
};
get('logout').onclick = async () => {
  get('notice').textContent = (await store.signOut()) ?? '';
};
get('retry').onclick = store.retry;
window.addEventListener('pageshow', (event) => { if (event.persisted) store.retry(); });
