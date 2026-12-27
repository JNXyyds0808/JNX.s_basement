(()=>{
 const header=document.querySelector('[data-alpha-nav]');
 const logo=document.createElement('a');
 logo.className='alpha-brand';
 logo.href=Jnx.route();
 logo.innerHTML='<span class="alpha-mark"><i></i><i></i><i></i></span>JNX<span class="alpha-period">.</span>';
 const nav=document.createElement('nav');
 nav.className='alpha-links';
 for(const [path,label] of [['','首页'],['chat/','聊天'],['profile/','资料'],['settings/','设置']]){
   const a=document.createElement('a'); a.href=path&&Jnx.journey?Jnx.journey.link(path):Jnx.route(path);a.textContent=label;
   if(!path && header.dataset.alphaNav==='home')a.setAttribute('aria-current','page');
   nav.append(a);
 }
 const account=document.createElement('button');
 account.className='alpha-login';
 header.replaceChildren(logo,nav,account);
 const panel=document.createElement('dialog');
 panel.className='account-panel';
 panel.setAttribute('aria-labelledby','auth-title');
 panel.innerHTML=`<button type="button" aria-label="关闭">×</button>
 <h2 id="auth-title">登录 JNX</h2>
 <nav class="auth-modes" aria-label="账号操作">
   <button type="button" data-mode="login">登录</button>
   <button type="button" data-mode="signup">注册</button>
   <button type="button" data-mode="guest">游客一键注册</button>
 </nav>
 <form>
   <label>用户名<input name="username" autocomplete="username" autocapitalize="off" spellcheck="false" required maxlength="64"></label>
   <small id="auth-help"></small>
   <label id="auth-password">密码<input name="password" type="password" autocomplete="current-password" required></label>
   <label id="auth-repeat" hidden>确认密码<input name="repeat" type="password" autocomplete="new-password" disabled></label>
   <button class="auth-go" type="submit">登录</button>
 </form>
 <p class="auth-result" role="status" aria-live="polite"></p>`;
 document.body.append(panel);
 const form=panel.querySelector('form'),controls=form.elements;
 const submit=form.querySelector('[type="submit"]'),note=panel.querySelector('.auth-result');
 const choices=panel.querySelectorAll('[data-mode]'),help=panel.querySelector('#auth-help');
 const close=panel.querySelector('[aria-label="关闭"]');
 const reminder=document.createElement('a');
 reminder.className='guest-password-reminder';
 reminder.textContent='游客账号尚未设置密码。离开这台设备前，先设置登录密码 →';
 reminder.href=Jnx.journey.link('settings/#password-settings');
 reminder.hidden=true;
 const greeting=document.querySelector('.greeting');
 if(greeting)(greeting.closest('.welcome-line')||greeting).after(reminder);
 let mode='login',busy=false;
 function select(next){
   mode=next;
   const guest=mode==='guest',signup=mode==='signup';
   for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
   for(const name of ['password','repeat']){
     const input=controls[name],off=guest||(name==='repeat'&&!signup);
     input.value='';input.disabled=off;input.required=!off;
     input.closest('label').hidden=off;
     input.autocomplete=mode==='login'?'current-password':'new-password';
   }
   controls.username.maxLength=mode==='login'?64:20;
   panel.querySelector('h2').textContent=guest?'以游客身份加入':signup?'创建 JNX 账号':'登录 JNX';
   submit.textContent=guest?'创建临时账号并登录':signup?'注册并登录':'登录';
   help.textContent=guest?'仅填新用户名，使用 3–20 位英文字母、数字或 . _ -。登录后可在设置中设密码。未设置前，退出或清除网站数据可能无法找回账号。':signup?'用户名为 3–20 位英文字母、数字或 . _ - ，密码至少 8 位。':'';
   help.hidden=!help.textContent;note.textContent='';
 }
 function open(next='login'){
   if(busy||Jnx.account().status==='ready')return;
   select(next);
   if(!panel.open)panel.showModal();
   controls.username.focus();
 }
 choices.forEach(b=>b.onclick=()=>{if(!busy){select(b.dataset.mode);controls.username.focus()}});
 close.onclick=()=>panel.close();
 panel.oncancel=e=>{if(busy)e.preventDefault()};
 panel.onclose=()=>form.reset();
 form.onsubmit=async e=>{
   e.preventDefault();
   if(busy)return;
   if(mode==='signup'&&controls.password.value!==controls.repeat.value){
     note.textContent='两次输入的密码不一致。';return;
   }
   busy=true;submit.disabled=close.disabled=true;
   choices.forEach(b=>b.disabled=true);
   note.textContent=mode==='login'?'正在确认账号…':'正在创建账号…';
   try{
     const error=mode==='login'
       ?await Jnx.store.signIn(controls.username.value,controls.password.value)
       :await Jnx.store.signUp(controls.username.value,controls.password.value,mode==='guest');
     note.textContent=error||'正在进入基地…';
   }catch{note.textContent='操作暂时未完成，请稍后重试。'}
   finally{
     controls.password.value=controls.repeat.value='';
     submit.disabled=close.disabled=busy=false;
     choices.forEach(b=>b.disabled=false);
   }
 };
 function paint(){
   const state=Jnx.account(),ready=state.status==='ready';
   account.textContent=ready?'退出':'登录';
   account.disabled=state.status==='loading';
   if(ready&&panel.open)panel.close();
   if(state.status==='unavailable'&&panel.open)note.textContent='会话暂时无法确认，请刷新页面。';
   if(greeting)greeting.textContent=ready&&state.profile?'欢迎回来，'+state.profile.display_name:'欢迎来到基地';
   reminder.hidden=!(ready&&state.needsPassword);
 }
 account.onclick=async()=>{
   if(Jnx.account().status==='ready'){
     const message=await Jnx.store.signOut();
     if(message){open();note.textContent=message}
   }else open();
 };
 function fromHash(){
   const next=location.hash.slice(1);
   if(!['login','guest','signup'].includes(next))return;
   history.replaceState(history.state,'',location.pathname+location.search);
   open(next);
 }
 Jnx.watch(['profile'],paint);paint();
 fromHash();addEventListener('hashchange',fromHash);
})();
