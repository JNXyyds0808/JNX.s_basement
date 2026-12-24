import { readProfile } from './profile.js';

const normalizeLogin = (username) => {
  const value = username.trim().toLowerCase();
  return /^[a-z0-9_.-]{3,20}$/.test(value) ? `${value}@jnx.local` : null;
};

const invalidSession = (error) => error && ([401, 403].includes(error.status) ||
  ['session_not_found', 'refresh_token_not_found', 'refresh_token_already_used'].includes(error.code));

export function createSessionStore(client, render) {
  let revision = 0;
  let action = null;
  let token;
  let state = { status: 'loading' };

  function publish(next) {
    state = next;
    render(next);
  }

  async function verify(session, request) {
    const { data, error } = await client.auth.getUser(session.access_token);
    if (request !== revision) return;
    if (error || !data?.user || data.user.id !== session.user?.id) {
      publish({ status: invalidSession(error) || !error ? 'expired' : 'unavailable' });
      return;
    }
    const id = data.user.id;
    const [profile, permission] = await Promise.all([
      readProfile(client, id),
      client.rpc('can_manage_site_updates'),
    ]);
    if (request !== revision) return;
    if (profile.status === 401 || permission.status === 401) {
      publish({ status: 'expired' });
      return;
    }
    publish({
      status: 'ready',
      userId: id,
      profile: profile.data,
      profileUnavailable: Boolean(profile.error),
      permission: permission.error ? 'unavailable' : permission.data === true ? 'admin' : 'member',
    });
  }

  function receive(session, force = false) {
    if (!session) {
      ++revision;
      token = undefined;
      publish({ status: 'guest' });
      return;
    }
    if (!force && token === session.access_token && ['loading', 'ready'].includes(state.status)) return;
    token = session.access_token;
    const request = ++revision;
    publish({ status: 'loading' });
    // Auth callbacks must return before making another SDK call.
    setTimeout(() => {
      if (request !== revision) return;
      verify(session, request).catch(() => {
        if (request === revision) publish({ status: 'unavailable' });
      });
    }, 0);
  }

  const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
    if (action === 'logout' && !session) return;
    receive(session);
  });

  async function retry() {
    const request = ++revision;
    publish({ status: 'loading' });
    try {
      const { data, error } = await client.auth.getSession();
      if (request !== revision) return;
      if (error) {
        publish({ status: invalidSession(error) ? 'expired' : 'unavailable' });
        return;
      }
      receive(data.session, true);
    } catch {
      if (request === revision) publish({ status: 'unavailable' });
    }
  }

  return {
    async signIn(username, password) {
      const email = normalizeLogin(username);
      if (!email) return '用户名须为 3–20 位字母、数字或 . _ -';
      if (action) return '账号操作正在进行。';
      action = 'login';
      try {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (!error) receive(data.session);
        return error ? (error.status >= 500 || !error.status
          ? '登录服务暂时不可用，请重试。' : '无法登录，请核对用户名和密码。') : null;
      } catch {
        return '登录服务暂时不可用，请重试。';
      } finally {
        action = null;
      }
    },
    async signOut() {
      if (action) return '账号操作正在进行。';
      action = 'logout';
      const request = ++revision;
      publish({ status: 'loading' });
      try {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (!error && request === revision) receive(null);
        if (error) throw error;
        return null;
      } catch {
        if (request === revision) publish({ status: 'unavailable' });
        return '暂时无法确认退出，请重试。';
      } finally {
        action = null;
      }
    },
    retry,
    acceptProfile(profile) {
      if (state.status === 'ready' && state.userId === profile.id) publish({ ...state, profile, profileUnavailable: false });
    },
    dispose() {
      ++revision;
      subscription.unsubscribe();
      client.auth.stopAutoRefresh();
    },
  };
}
