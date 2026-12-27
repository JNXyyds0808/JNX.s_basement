'use strict';
// Generate a static, local-data-only review version. Never use the release bundle here.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const arg=process.argv[2];
if(!arg)throw Error('Pass an empty output directory outside the checkout');
const out=path.resolve(arg);
if(out===root||out.startsWith(root+path.sep)||(fs.existsSync(out)&&fs.readdirSync(out).length))throw Error('Expected a fresh directory outside the checkout');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; img-src \'self\' data: blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">';
const written=[];
function write(file,content){
  if(file.endsWith('.html')){
    content=content.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/gi,'')
      .replace('<head>','<head>'+csp+'<meta name="robots" content="noindex,nofollow">')
      .replace('<title>','<title>模拟版 · ');
  }
  if(typeof content==='string'){
    const danger=/(?:supabase|sb_publishable_|sb_secret_|\/JNX\.s_basement\/|https?:\/\/(?!www\.w3\.org\/))/i;
    if(danger.test(content))throw Error('Unexpected remote or release dependency in '+file);
    if(file.endsWith('.html')&&/type="password"|type="module"/i.test(content))throw Error('Unexpected account UI in '+file);
  }
  const to=path.join(out,file);
  fs.mkdirSync(path.dirname(to),{recursive:true});
  fs.writeFileSync(to,content);written.push(file);
}
function copy(source,target=source){
  const src=path.join(root,source);
  if(fs.statSync(src).isDirectory()){
    for(const name of fs.readdirSync(src))copy(source+'/'+name,target+'/'+name);
  }else if(/\.(?:js|css|html|svg)$/.test(source)){
    write(target,read(source).replaceAll('../v0.3.1/assets/','../assets/'));
  }else if(/\.(?:webp|woff2|txt)$/.test(source))write(target,fs.readFileSync(src));
  else throw Error('Unexpected source file '+source);
}
const page=(title,base,styles,body,scripts=[])=>`<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title} · JNX</title><link rel="icon" href="data:,">
${styles.concat('shared/nav.css').map(x=>'<link rel="stylesheet" href="'+base+x+'">').join('\n')}
${['shared/platform.js','shared/navigation.js',...scripts].map(x=>'<script defer src="'+base+x+'"></script>').join('\n')}
</head><body>${body}</body></html>`;
const script=fn=>'('+String(fn)+')();\n';
for(const file of [
  'assets','shared/nav.css','shared/icons.js','shared/management.js','shared/journey.js',
  'styles.css','module-themes.css','modules.js','routes.js','weather.js','environment.js','workbench.js','category.html','centers.css',
  'members.html','members.css','directory.js','profile/styles.css','points','moments','archive.html','shelves.js',
  'ai','code-lab.html'
]){
  if(file==='code-lab.html'){
    write(file,read(file)
      .replace('data-text="warning"></p>','>全程模拟，不发送 AI 请求或扣除实际积分。</p>')
      .replace(/<button [^>]*id="send"[^>]*><\/button>/,'<button id="send" hidden disabled></button><small>仅供预览，不发送群聊消息</small>'));
  }else copy(file);
}
write('index.html',read('index.html').replace('href="CHANGELOG.md"','href="hub/#updates" data-journey'));
write('shared/platform.js',fs.readFileSync(path.join(__dirname,'platform.js'),'utf8')+'\n'+read('shared/journey.js'));

function previewNavigation(){
  const header=document.querySelector('[data-alpha-nav]');
  const brand=document.createElement('a');
  brand.className='alpha-brand';brand.href=Jnx.route();
  brand.innerHTML='<span class="alpha-mark"><i></i><i></i><i></i></span>JNX<span class="alpha-period">.</span>';
  const nav=document.createElement('nav');nav.className='alpha-links';
  for(const [path,label] of [['','首页'],['chat/','聊天'],['profile/','资料'],['settings/','设置']]){
    const link=document.createElement('a');
    link.textContent=label;link.href=path?Jnx.journey.link(path):Jnx.route();
    if(path===location.pathname.slice(new URL(Jnx.route()).pathname.length))link.setAttribute('aria-current','page');
    nav.append(link);
  }
  const role=document.createElement('span');role.className='alpha-login';role.textContent='模拟版';
  header.replaceChildren(brand,nav,role);
  const greeting=document.querySelector('.greeting');
  if(greeting)greeting.textContent='欢迎回来，'+Jnx.account().profile.display_name;
  if(header.dataset.alphaNav==='ai'){
    const tools=document.querySelector('#ai-tools');
    if(tools){
      Jnx.journey.parent(tools.querySelector('.return'));
      for(const link of tools.querySelectorAll('a:not(:first-child)'))link.href=Jnx.journey.link(link.href);
    }
  }
}
write('shared/navigation.js',script(previewNavigation));

// The session page contains the production sign-in and settings forms. Keep only its profile section.
const profile=read('profile/index.html').match(/<section id="profile"[^>]*>[\s\S]*?<\/section>\s*<div id="profile-moments"><\/div>\s*<\/section>/)?.[0];
if(!profile)throw Error('Profile template changed');
const identity=profile.replace('id="profile" hidden','id="profile"').replaceAll('/JNX.s_basement/','../')
  .replace('/settings/">编辑资料','/settings/">资料设置');
write('profile/index.html',page('个人主页','../',['profile/styles.css','moments/profile.css'],
  '<div class="shell"><header class="alpha-nav" data-alpha-nav="profile"></header><main>'+identity+'</main></div>',
  ['moments/profile.js','profile/review.js']));
async function renderProfile(){
  const get=id=>document.getElementById(id);
  const userId=Jnx.account().userId;
  const member=new URL(location.href).searchParams.get('member')||userId;
  const user=(await Jnx.roster()).find(u=>u.id===member);
  Jnx.journey.parent(get('profile-back'));
  document.querySelector('.page-tools a.button').href=Jnx.journey.link('members.html');
  document.querySelector('.cover-image').style.setProperty('--cover','url("../assets/alpine-base.webp")');
  if(!user){
    get('profile-identity').hidden=true;get('profile-status').hidden=false;
    get('profile-status').textContent='模拟版中没有这位成员。';return;
  }
  get('profile-title').textContent=user.name;
  get('profile-initial').textContent=user.mark;
  get('profile-handle').textContent='@'+user.username;
  get('profile-bio').textContent='模拟版体验账号';
  get('profile-actions').hidden=member!==userId;
  get('profile-actions').querySelector('a').href=Jnx.journey.link('settings/');
  get('profile-dm').hidden=member===userId;
  get('profile-dm').onclick=()=>location.assign(Jnx.journey.link('chat/'));
  JnxMoments.mountProfile(get('profile-moments'),member);
}
write('profile/review.js',script(renderProfile));
copy('integration/alpha-0.5/ui','hub');
write('hub/cloud.js',`'use strict';
const Backend={
  state:page=>Jnx.six.call('state',{page}),
  send:(op,b)=>Jnx.six.call(op,b),
  archive:'../archive.html',home:'../',chat:'../chat/',ai:'../code-lab.html'
};
const noCloud=async()=>{throw Error('模拟版未连接作品库，不能上传或发布作品。')};
const Store={list:()=>Jnx.six.call('library'),save:noCloud,url:noCloud,upload:noCloud};
function flag(){
  if(!/^#(edit|compose)(?:\\/|$)/.test(location.hash))return;
  const note=document.createElement('p');
  note.textContent='模拟版未连接作品库，不能上传或发布作品。';
  const main=document.querySelector('main');
  main.before(note);
  addEventListener('hashchange',()=>note.remove(),{once:true});
}
addEventListener('hashchange',flag);flag();
`);
for(const [file,title,desc] of [
  ['chat/index.html','社区聊天','公开审阅不连接聊天服务。可以从动态中心体验成员互动。'],
  ['settings/index.html','设置中心','公开审阅不连接账号设置。场景及置顶偏好可以在首页调整。'],
  ['archive-reader.html','历史档案','历史原文需要正式账号阅读，本次审阅仅展示档案入口。'],
  ['legacy.html','旧版基地','旧版账号、日志和小游戏未接入本次审阅。'],
  ['christmas/index.html','圣诞庭院','本轮审阅聚焦首页、积分和动态，未接入季节活动。']
]){
  const prefix=file.includes('/')?'../':'';
  write(file,page(title,prefix,['hub/style.css','hub/space.css'],`
    <header class="alpha-nav hub-top" data-alpha-nav="review"></header>
    <main><a class="return" data-return href="${prefix}">← 返回上一级</a>
    <h1>${title}</h1><section class="panel"><h2>本次模拟未开放</h2><p>${desc}</p>
    <div class="bar"><a class="cta" href="${prefix}">返回首页</a>
    <a class="link" data-destination="moments/" href="${prefix}moments/">动态中心 ↗</a></div></section></main>`));
}
console.log('Created local-only JNX review build in',out,'with',written.length,'files');
