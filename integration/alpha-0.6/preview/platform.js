// Offline review build only. Deploy in place of shared/platform.js, never alongside it.
(()=>{
  'use strict';
  const root=new URL('../',document.currentScript.src);
  const route=(path='')=>new URL(path,root).href;
  const key='jnx06-preview:'+root.pathname;
  const uid=()=>crypto.randomUUID();
  const dayMs=86400000;
  const iso=(t=Date.now())=>new Date(t).toISOString();
  const day=(t=Date.now())=>iso(t).slice(0,10);
  const monday=d=>day(Date.parse(d)-(new Date(d).getUTCDay()+6)%7*dayMs);
  const [member,friend,host]=[1,2,3].map(i=>'00000000-0000-4000-8000-00000000000'+i);
  const actor=localStorage.getItem(key+':role')===host?host:member;
  const owner=actor===host;
  const people=[
    {id:member,name:'小满',mark:'满',tone:'mint',username:'preview_member'},
    {id:friend,name:'林间',mark:'林',tone:'amber',username:'preview_neighbor'},
    {id:host,name:'体验站主',mark:'站',tone:'lilac',username:'preview_host'}
  ].map((p,i)=>({...p,image:null,last:iso(Date.now()-[125000,3250000,36000000][i])}));
  const roster=async()=>structuredClone(people);
  const who=people.find(p=>p.id===actor);
  const account=()=>({userId:actor,status:'ready',permission:owner?'admin':'member',
    profile:{id:actor,username:who.username,display_name:who.name,avatar_url:null,bio:'模拟版体验账号'}});
  const watches=new Set();
  function watch(keys,fn){
    const w={keys,fn};watches.add(w);
    return ()=>watches.delete(w);
  }
  const preference=(name)=>key+':'+actor+':'+name;
  function read(name){
    const saved=localStorage.getItem(preference(name));
    if(saved)return JSON.parse(saved);
    if(name==='pins')return ['ai','archive','moments','community'];
    if(name==='environment')return {environment:'lake',night:false};
    if(name==='profile')return account().profile;
    return {};
  }
  function write(name,value){
    try{localStorage.setItem(preference(name),JSON.stringify(value))}catch{return false}
    for(const w of watches)if(w.keys.includes(name))w.fn();
    return true;
  }
  const baseImages={lake:'alpine',rain:'city',sunset:'canyon'};
  function seed(){
    const ago=minutes=>iso(Date.now()-minutes*60000);
    return {
      members:{},budget:0,version:1,shop:[],orders:[],reviewers:[],cases:[],
      config:{cap:34,values:{suggest:4,bug:6,test:6,feedback:4,study:8,relay:6},tasks:{},hint:12,price:0,budget:0,product:''},
      posts:[
        {id:2,member:friend,title:'天黑前的十分钟',body:'刚好赶上湖面最安静的时候。你们更喜欢湖边，还是下雨的城市？',
          images:['lake','rain'],created:ago(24),hearts:[host],
          comments:[{id:1,member:host,body:'我选湖边，能看到远山的倒影。',created:ago(8)}]},
        {id:1,member:host,title:'峡谷的最后一束光',body:'留一张傍晚的风景。',images:['sunset'],created:ago(158),hearts:[],comments:[]}
      ]
    };
  }
  const check=(ok,message='操作未完成')=>{if(!ok)throw Error(message)};
  function journal(m,kind,label,delta,created=iso(),category=null){
    m.balance+=delta;
    m.ledger.unshift({created,day:day(Date.parse(created)),kind,label,delta,balance:m.balance,category});
  }
  function person(s,id){
    if(!s.members[id]){
      const m=s.members[id]={balance:500,ledger:[],claimed:{},names:{},notes:[],receipts:{}};
      [8,15,10,18,6,12].forEach((p,i)=>journal(m,'earn','模拟贡献',p,iso(Date.now()-(6-i)*dayMs)));
    }
    return s.members[id];
  }
  const remaining=s=>Math.max(0,2-s.posts.filter(p=>p.member===actor&&p.created.startsWith(day())).length);
  function tasks(s,m){
    const d=day(),weekStart=monday(d),published=Number(remaining(s)<2);
    // Sample accounts have completed online time and messaging before review starts.
    const activity=15+10*published,weekActivity=20*(Date.parse(d)-Date.parse(weekStart))/dayMs+activity;
    const rewards=[['first',9,5],['second',17,10],['week',117,20]].map(([id,threshold,value])=>({
      id,threshold,value,claimed:!!m.claimed[id+':'+(id==='week'?weekStart:d)]
    }));
    return {day:d,weekStart,activity,weekActivity,total:25,weekTotal:175,minutes:15,rewards,
      unclaimed:rewards.filter(r=>!r.claimed&&r.threshold<=(r.id==='week'?weekActivity:activity)).length,
      tasks:[
        {id:'online',name:'累计在线 15 分钟',goal:15,progress:15,value:10},
        {id:'messages',name:'发送 3 条消息',goal:3,progress:3,value:5},
        {id:'post',name:'发布 1 条动态',goal:1,progress:published,value:10}
      ]};
  }
  const earned=(m,d=day())=>m.ledger.filter(t=>t.day===d&&t.kind==='earn').reduce((n,t)=>n+t.delta,0);
  function state(s,m){
    const judge=owner||s.reviewers.includes(actor);
    const history=Array.from({length:7},(_,i)=>{
      const d=day(Date.now()-(6-i)*dayMs);
      return {day:d,points:earned(m,d)+m.ledger.filter(t=>t.day===d&&t.kind==='activity').reduce((n,t)=>n+t.delta,0)};
    });
    return {...tasks(s,m),actor,owner,judge,balance:m.balance,legacy:lab().balance,ledger:m.ledger,history,earned:earned(m),
      config:s.config,cap:s.config.cap,values:s.config.values,orders:s.orders.filter(o=>owner||o.member===actor),
      version:s.version,budget:s.budget,shop:s.shop.filter(i=>owner||i.enabled),notes:m.notes,hints:0,
      reviewers:owner?s.reviewers:[],cases:s.cases.filter(c=>judge||[c.member,c.partner].includes(actor))};
  }
  function feed(s,b){
    const all=s.posts.filter(p=>(!b.member||b.member===p.member)&&(b.before==null||p.id<b.before));
    const posts=all.slice(0,10).map(({hearts,...p})=>({...p,likes:hearts.length,liked:hearts.includes(actor)}));
    return {actor,remaining:remaining(s),posts,next:all.length>10?posts.at(-1).id:null};
  }

  function record(s,m,op,b){
    if(op==='claim'){
      const t=tasks(s,m),r=t.rewards.find(r=>r.id===b.kind);
      check(t.day===b.day&&r,'请刷新任务');
      const weekly=r.id==='week';
      check((weekly?t.weekActivity:t.activity)>=r.threshold,'尚未达到领取条件');
      if(!r.claimed){
        m.claimed[r.id+':'+(weekly?t.weekStart:t.day)]=true;
        journal(m,'activity',weekly?'周活跃礼包':'活跃度宝箱',r.value);
      }
    }else if(op==='alias'){
      const name=b.name.trim();
      check(b.member!==actor&&people.some(p=>p.id===b.member)&&name.length<=30,'请检查备注');
      if(name)m.names[b.member]=name;else delete m.names[b.member];
    }else if(op==='post'){
      check(remaining(s)>0,'今天已发布两条动态');
      check(b.title.trim()&&b.body.trim()&&b.images.length>=1&&b.images.length<=9,'请填写动态并选择 1 到 9 张图片');
      s.posts.unshift({id:s.posts[0].id+1,member:actor,title:b.title.trim(),body:b.body.trim(),
        images:b.images,created:iso(),hearts:[],comments:[]});
    }else if(op==='like'||op==='comment'){
      const p=s.posts.find(p=>p.id===b.id);
      check(p,'动态不存在');
      if(op==='like'){
        p.hearts=p.hearts.filter(id=>id!==actor);
        if(b.liked)p.hearts.push(actor);
      }else{
        check(b.body.trim()&&b.body.length<=500,'请检查评论内容');
        p.comments.push({id:p.comments.length+1,member:actor,created:iso(),body:b.body.trim()});
      }
    }else if(op==='shop'){
      check(owner,'仅限站主管理');
      check(b.version===s.version,'商店已更新，请刷新');
      s.shop=b.items;s.version++;s.budget=b.budget;
    }else if(op==='buy'){
      const item=s.shop.find(i=>i.id===b.id&&i.enabled);
      check(!owner&&item&&item.price===b.price&&item.name===b.name&&s.budget>0,'不可申请或商品已更新');
      check(!s.orders.some(o=>o.member===actor&&(o.status==='pending'||Date.now()-Date.parse(o.created)<30*dayMs)),'每 30 天限申请一次');
      const used=s.orders.filter(o=>o.status!=='declined'&&o.created.startsWith(day().slice(0,7))).reduce((n,o)=>n+o.price,0);
      check(used+item.price<=s.budget,'本月预算不足');
      check(m.balance>=item.price,'余额不足');
      journal(m,'hold',item.name,-item.price);
      s.orders.unshift({id:b.request||uid(),created:iso(),member:actor,product:item.name,price:item.price,status:'pending'});
    }else if(op==='settle'){
      const o=s.orders.find(o=>o.id===b.id);
      check(owner&&o?.status==='pending','无法处理该申请');
      o.status=b.approve?'approved':'declined';
      if(!b.approve)journal(person(s,o.member),'refund',o.product,o.price);
    }else if(op==='configure'){
      check(owner,'仅限站主管理');s.config=b.config;
    }else if(op==='reviewer'){
      check(owner&&people.some(p=>p.id===b.member)&&b.member!==actor,'请选择成员');
      s.reviewers=s.reviewers.filter(id=>id!==b.member);
      if(b.enable)s.reviewers.push(b.member);
    }else if(op==='submit'){
      check(Object.hasOwn(s.config.values,b.kind)&&b.subject&&b.evidence.length>=20,'请填写标题和至少 20 字正文');
      check(b.kind!=='relay'||b.partner,'请选择接力同伴');
      s.cases.unshift({...b,id:uid(),member:actor,created:iso(),status:b.partner?'invited':'pending',votes:0});
    }else if(op==='reply'){
      const c=s.cases.find(c=>c.id===b.id);
      check(c?.status==='invited'&&c.partner===actor,'仅限受邀同伴答复');
      c.status=b.approve?'pending':'declined';c.reply=b.note;
    }else if(op==='review'){
      const c=s.cases.find(c=>c.id===b.id);
      check((owner||s.reviewers.includes(actor))&&c?.status==='pending'&&![c.member,c.partner].includes(actor),'不能复核此项');
      check(b.note.trim().length>=6,'请填写至少 6 字复核意见');
      c.reason=b.note;
      if(!owner&&b.approve){
        check(c.firstVote!==actor,'已复核');
        c.votes++;c.firstVote=actor;
        if(c.votes<2)return;
      }
      c.status=b.approve?'accepted':'declined';
      if(b.approve){
        for(const id of [c.member,c.partner].filter(Boolean)){
          const p=person(s,id),duplicate=p.ledger.some(t=>t.day===day()&&t.category===c.kind);
          const points=duplicate?0:Math.max(0,Math.min(s.config.values[c.kind],s.config.cap-earned(p)));
          if(points)journal(p,'earn',c.subject,points,iso(),c.kind);
          c[id===c.member?'award':'partner_award']=points;
        }
      }
    }else if(op==='note'){
      m.notes.unshift({...b.item,id:uid(),created:iso()});
    }else throw Error('此功能未包含在本轮模拟中');
  }
  async function call(op,b={}){
    const raw=localStorage.getItem(key);
    const s=raw?JSON.parse(raw):seed(),m=person(s,actor);
    if(!raw)localStorage.setItem(key,JSON.stringify(s));
    if(op==='library')return {owner,rows:[]};
    if(op==='state'||op==='points')return state(s,m);
    if(op==='summary'||op==='heartbeat')return tasks(s,m);
    if(op==='feed')return feed(s,b);
    if(op==='aliases')return {names:m.names};
    if(b.request&&m.receipts[b.request])return {ok:true};
    record(s,m,op,b);
    if(b.request)m.receipts[b.request]=true;
    localStorage.setItem(key,JSON.stringify(s));
    if(op==='claim'||op==='post')document.dispatchEvent(new CustomEvent('jnx:rewards',{detail:tasks(s,m)}));
    return {ok:true};
  }
  // Only files selected in this browser are written to its private review store.
  function pictures(id,blob){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open(key,1);
      open.onupgradeneeded=()=>open.result.createObjectStore('images');
      open.onerror=()=>reject(Error('浏览器无法访问本地图片'));
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('images',blob?'readwrite':'readonly');
        const table=tx.objectStore('images'),req=blob?table.put(blob,id):table.get(id);
        tx.oncomplete=()=>{db.close();resolve(req.result)};
        tx.onabort=()=>{db.close();reject(Error('本地存储空间不足'))};
      };
    });
  }
  async function upload(file,kind){
    check(kind==='moments'||(kind==='shop'&&owner),'无上传权限');
    check(file.size<16*1024*1024,'请选择小于 16 MiB 的图片');
    const source=await createImageBitmap(file);
    const c=document.createElement('canvas');
    const scale=Math.min(1,(kind==='shop'?840:1440)/Math.max(source.width,source.height));
    c.width=Math.max(1,Math.round(source.width*scale));c.height=Math.max(1,Math.round(source.height*scale));
    c.getContext('2d').drawImage(source,0,0,c.width,c.height);source.close();
    const blob=await new Promise(done=>c.toBlob(done,'image/webp',.86));
    check(blob,'图片处理失败');
    return pictures(uid(),blob);
  }
  async function image(id){
    if(Object.hasOwn(baseImages,id))return route('assets/'+baseImages[id]+'-base.webp');
    const blob=await pictures(id);
    check(blob,'本地图片不可用');
    return URL.createObjectURL(blob);
  }

  const hub={
    rpc:async(op,b)=>{
      try{return {data:await call(op,b),error:null}}
      catch(e){return {error:{code:'P0001',message:e.message}}}
    },
    upload:async()=>({error:true}),download:async()=>({error:true})
  };
  function lab(){
    const row=read('lab');
    return {day:day(),balance:row.balance??80,remaining:row.day===day()?row.remaining:10,
      extras:(row.extras||[]).filter(until=>until>Date.now())};
  }
  const codeLab={
    shop:async()=>({data:{balance:lab().balance,items:[{id:7,title:'Code Lab 临时输入次数',price:25,is_active:true}]}}),
    redeem:async id=>{
      const row=lab();
      if(id!==7||row.balance<25)return {error:Error('模拟余额不足')};
      row.balance-=25;row.extras.push(Date.now()+2*dayMs);
      return {data:write('lab',row)};
    },
    analyze:async({language})=>{
      const row=lab(),en=language==='en';
      if(row.remaining)row.remaining--;
      else if(row.extras.length)row.extras.shift();
      else return {data:{error:en?'Demo limit reached':'模拟额度已用完'}};
      write('lab',row);
      const analysis=en?'Preview response only. No AI request has been sent. Open Java practice for local step debugging.'
        :'模拟回复 · 本页可体验额度与对话流程。没有发送 AI 请求，实际单步调试请打开 Java 练习。';
      return {data:{analysis,remaining:row.remaining}};
    },
    share:async()=>({error:Error('模拟版不发送群聊消息')})
  };
  const store={signIn:async()=>'模拟版无需登录',signOut:async()=>null};
  window.Jnx={account,watch,store,route,read,write,pinLimit:4,roster,hub,codeLab,six:{call,upload,image,roster}};

  function switchRole(){
    localStorage.setItem(key+':role',owner?member:host);
    sessionStorage.removeItem('jnx05:management');
    location.assign(route());
  }
  function mark(){
    document.querySelector('.account-panel')?.remove();
    const signOut=document.querySelector('.alpha-login');
    const badge=document.createElement('button');
    badge.type='button';badge.className='alpha-login';badge.textContent='模拟版';
    badge.title='本地审阅 · 当前为'+(owner?'站主':'成员')+' · 点击切换身份';
    badge.setAttribute('aria-label',badge.title);
    Object.assign(badge.style,{color:'#ffe4b4',background:'#402e30',borderColor:'#e9bc8766',fontSize:'12px',paddingInline:'6px'});
    badge.onclick=switchRole;
    if(signOut)signOut.replaceWith(badge);
    else{
      Object.assign(badge.style,{position:'fixed',right:'12px',top:'10px',zIndex:50});
      document.body.append(badge);
    }
    // Keep the role control out of the editor, viewer, and reward shortcut.
    if(document.querySelector('[data-alpha-nav="home"]')){
      const role=document.createElement('button');
      role.type='button';role.textContent=owner?'切为成员':'切为站主';
      role.title='仅供模拟体验，所有操作只保留在当前浏览器';
      Object.assign(role.style,{
        position:'fixed',right:'max(14px, env(safe-area-inset-right), 1.6vw)',
        bottom:'calc(max(14px, env(safe-area-inset-bottom)) + 76px)',zIndex:10,
        background:'#1b1928ed',border:'1px solid #d2bc9b66',borderRadius:'14px',padding:'7px 8px',
        color:'#ffe7ba',font:'500 12px system-ui',cursor:'pointer',lineHeight:'18px'
      });
      role.onclick=switchRole;
      document.body.append(role);
      const sync=()=>{role.hidden=document.body.classList.contains('editing-pins')};
      new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});sync();
    }
  }
  addEventListener('DOMContentLoaded',mark,{once:true});
  addEventListener('pageshow',e=>{if(e.persisted&&owner!==(localStorage.getItem(key+':role')===host))location.reload()});
  addEventListener('storage',e=>{
    if(e.key===key+':role')location.reload();
    else if(e.key===key){
      call('summary').then(detail=>document.dispatchEvent(new CustomEvent('jnx:rewards',{detail})));
    }
  });
})();
