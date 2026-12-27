import { readProfile } from './profile.js';

const normalizeLogin = (username) => {
  const value = username.trim().toLowerCase();
  return /^[a-z0-9_.-]{3,20}$/.test(value) ? `${value}@jnx.local` : null;
};

const invalidSession = (error) => error && ([401, 403].includes(error.status) ||
  ['session_not_found', 'refresh_token_not_found', 'refresh_token_already_used'].includes(error.code));

function passwordProblem(password){
  if(typeof password!=='string'||password.length<8||!password.trim())return '请设置至少 8 位的密码。';
  if(new TextEncoder().encode(password).length>72)return '密码过长，请控制在 72 字节内。';
  return null;
}
// An unretained random credential allows a username-only start without creating
// a blank or shared password. Only the Supabase session can be used afterwards.
function temporarySecret(){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  try{return 'Aa1!'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}
  finally{bytes.fill(0)}
}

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
      // Display hint only. Never authorize from user-editable metadata.
      needsPassword: data.user.user_metadata?.jnx_needs_password === true,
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
      if (!password) return '请输入密码。游客请先在原设备设置密码。';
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
    async signUp(username, password, temporary=false) {
      const email=normalizeLogin(username);
      if (!email || /(^\.|\.\.|\.$)/.test(email.split('@')[0])) return '用户名需为 3–20 位英文字母、数字或 . _ - ，点号不能连续或放在首尾。';
      if (action || !['guest','expired'].includes(state.status)) return '请先确认当前账号状态。';
      if (!temporary && passwordProblem(password)) return passwordProblem(password);
      action='signup';
      try{
        const handle=email.split('@')[0];
        const {data,error}=await client.auth.signUp({
          email, password:temporary?temporarySecret():password,
          options:{data:{username:handle,display_name:handle,jnx_needs_password:temporary===true}}
        });
        if(error?.status===429)return '操作太频繁，请稍后重试。';
        if(error?.code==='weak_password')return '请使用更强的密码。';
        if(error?.code==='signup_disabled')return '暂未开放新账号注册。';
        if(error||!data.session?.user?.id||data.session.user.email!==email)
          return '未能创建并登录新账号。已有账号请用原密码登录，或换一个用户名。';
        receive(data.session);
        return null;
      }catch{return '注册暂时不可用，请检查网络后重试。'}
      finally{action=null}
    },
    async setPassword(password) {
      if(action || state.status!=='ready')return '请确认登录状态后重试。';
      const problem=passwordProblem(password);
      if(problem)return problem;
      const account=state.userId;
      action='password';
      try{
        const {data:current,error:stale}=await client.auth.getUser();
        if(stale||current.user?.id!==account||state.userId!==account)return '会话有变化，请刷新页面。';
        const {data,error}=await client.auth.updateUser({password,data:{jnx_needs_password:false}});
        if(error?.code==='same_password')return '新密码与当前密码相同。';
        if(error?.code==='weak_password')return '请使用更强的密码。';
        if(error?.code==='reauthentication_needed')return '本次修改需要重新验证身份，请联系站主。';
        if(error||data.user?.id!==account)return '密码没有更新，请稍后重试。';
        if(state.status==='ready'&&state.userId===account)publish({...state,needsPassword:false});
        return null;
      }catch{return '无法确认密码是否已保存，请保持登录并检查网络。'}
      finally{action=null}
    },
    async signOut() {
      if (state.needsPassword && !window.confirm('尚未设置密码，退出后可能无法再登录。确定退出？')) return null;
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
