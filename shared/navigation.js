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
 panel.innerHTML='<button type="button" aria-label="关闭">×</button><h2>登录 JNX</h2><form><label>用户名<input name="username" autocomplete="username" required maxlength="64"></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">登录</button></form><p role="status"></p>';
 document.body.append(panel);
 const form=panel.querySelector('form');
 const note=panel.querySelector('p');
 panel.querySelector('button').onclick=()=>panel.close();
 panel.onclose=()=>form.reset();
 form.onsubmit=async e=>{
   e.preventDefault();
   const submit=form.querySelector('button');
   submit.disabled=true;
   note.textContent=await Jnx.store.signIn(form.username.value,form.password.value)||'';
   form.password.value='';
   submit.disabled=false;
 };
 function paint(){
   const state=Jnx.account();
   const ready=state.status==='ready';
   account.textContent=ready?'退出':'登录';
   account.disabled=state.status==='loading';
   if(ready && panel.open)panel.close();
   const greeting=document.querySelector('.greeting');
   if(greeting)greeting.textContent=ready&&state.profile?'欢迎回来，'+state.profile.display_name:'欢迎来到基地';
 }
 account.onclick=async()=>{
   if(Jnx.account().status==='ready'){
     const message=await Jnx.store.signOut();
     if(message){note.textContent=message;panel.showModal()}
   }else{note.textContent='';panel.showModal()}
 };
 Jnx.watch(['profile'],paint);paint();
 if(location.hash==='#login')panel.showModal();
})();
