'use strict';
(()=>{
  const $=s=>document.querySelector(s);
  const copy={
    zh:{center:'AI 互动',debug:'Java 单步练习 ↗',problem:'题目解析',code:'代码分析',quick:'快速生成',hint:'思路与知识点',steps:'分步讲解',solution:'参考代码',label:'输入内容',placeholder:'粘贴中文或英文 Java 题目…',codeph:'粘贴 Java 代码…',quickph:'描述要生成的 Java 程序…',submit:'开始分析',generate:'生成代码',output:'分析结果',emptyView:'回答会显示在这里，你可以继续追问。',quota:'今日剩余次数',unlimited:'不限次数',follow:'继续追问',followph:'针对上次回答继续提问…',empty:'请输入题目或代码',login:'请先登录 JNX 账号',loading:'正在分析…',error:'请求未完成，请稍后再试。',copy:'复制',copied:'已复制',share:'分享至群聊',preview:'群聊分享预览',privacy:'群聊成员将看到完整问题与回答，请先移除私人信息。',note:'补充说明（可选）',cancel:'取消',send:'确认分享',sent:'已分享至群聊'},
    en:{back:'← Home',center:'AI Hub',debug:'Java practice ↗',problem:'Problem Help',code:'Code Review',quick:'Quick Generate',hint:'Hints & Concepts',steps:'Step by Step',solution:'Sample Solution',label:'Input',placeholder:'Paste a Java problem in English or Chinese…',codeph:'Paste Java code…',quickph:'Describe the Java program to generate…',submit:'Analyze',generate:'Generate code',output:'Response',emptyView:'Your response and follow-up questions will appear here.',quota:'Remaining today',unlimited:'Unlimited',follow:'Ask Follow-up',followph:'Ask about the last answer…',empty:'Enter a question or code.',login:'Sign in to JNX first.',loading:'Analyzing…',error:'Request failed. Please try again.',copy:'Copy',copied:'Copied',share:'Share to chat',preview:'Preview group post',privacy:'Group members will see the full question and answer. Please remove private information.',note:'Optional note',cancel:'Cancel',send:'Confirm share',sent:'Shared to group chat.'}
  };
  Object.assign(copy.zh,{
    warning:'提交和追问优先使用正常额度，不扣积分。AI 服务费用由站点承担。',
    extra:'额外次数',terms:'正常额度用完后，可用 25 旧积分兑换 1 次临时输入，兑换后 48 小时内有效。',
    redeem:'兑换 1 次',refresh:'刷新',balance:'旧积分余额',checking:'正在检查可兑换次数…',
    unavailable:'目前没有可兑换的临时次数。',insufficient:'旧积分不足。',shopError:'暂时无法读取兑换信息。',
    confirmTitle:'兑换 1 次临时输入？',confirmTerms:'确认后立即扣除 25 旧积分，临时次数 48 小时后失效。正常额度仍优先使用。',
    approve:'确认扣除 25 分',redeeming:'正在兑换…',redeemed:'已兑换 1 次临时输入，48 小时内有效。',
    uncertain:'未能确认兑换结果，请先核对旧积分余额，避免重复兑换。',noNeed:'当前账号不限次数，无需兑换。'
  });
  Object.assign(copy.en,{
    warning:'Requests and follow-ups use the regular allowance first at no point cost. JNX covers the AI service fees.',
    extra:'Extra requests',terms:'After using your regular allowance, you can spend 25 legacy points on one more request. It expires 48 hours after redemption.',
    redeem:'Redeem 1 request',refresh:'Refresh',balance:'Legacy points',checking:'Checking availability…',
    unavailable:'No extra requests are currently available.',insufficient:'Insufficient legacy points.',shopError:'Unable to load redemption details.',
    confirmTitle:'Redeem one extra request?',confirmTerms:'This deducts 25 legacy points now. The request expires in 48 hours. Regular requests are always used first.',
    approve:'Spend 25 points',redeeming:'Redeeming…',redeemed:'One extra request added. Use it within 48 hours.',
    uncertain:'Could not verify redemption. Check your legacy balance before trying again.',noNeed:'Your account has unlimited requests.'
  });
  let language='zh',mode='problem',depth='hint',turns=[],remaining=null,sharing,actor,revision=0;
  const text=()=>copy[language];
  const dialog=$('#preview'),result=$('#answers'),status=$('#status');
  const back=$('#lab-back'),quota=$('#quota'),confirmQuota=$('#confirm-quota');
  Jnx.journey.parent(back);
  const returnLabel=back.textContent;
  for(const link of document.querySelectorAll('.lab-path [data-destination]')){
    const dest=new URL(link.href),prev=new URL(back.href);
    link.hidden=dest.pathname===prev.pathname&&dest.hash===prev.hash;
  }
  function render(){
    const t=text();
    document.documentElement.lang=language==='zh'?'zh-CN':'en';
    $('#lang').textContent=language==='zh'?'EN':'中文';
    back.textContent=language==='zh'?returnLabel:Jnx.journey.has()?'← Back':t.back;
    for(const b of document.querySelectorAll('[data-text]'))b.textContent=t[b.dataset.text];
    for(const b of document.querySelectorAll('[data-mode],[data-depth]')){
      const k=b.dataset.mode||b.dataset.depth;
      b.textContent=t[k];
      b.setAttribute('aria-pressed',String(k===mode||k===depth));
    }
    $('#depth').hidden=mode==='quick';
    $('#source').placeholder=t[mode==='quick'?'quickph':mode==='code'?'codeph':'placeholder'];
    $('#analyze').textContent=mode==='quick'?t.generate:t.submit;
    $('#question').placeholder=t.followph;
    $('#note').placeholder=t.note;
    $('#remaining').textContent=remaining===-2?t.unlimited:remaining==null?'':t.quota+' '+remaining+'/10';
    renderOffer();
    $('#empty').hidden=!!turns.length;
    $('#follow').hidden=!turns.length;
    result.replaceChildren();
    for(const turn of turns){
      const card=document.createElement('article'),q=document.createElement('p');
      q.className='question';q.textContent=turn.q;card.append(q);
      for(const part of turn.a.split(/(```[\s\S]*?```)/g)){
        if(!part)continue;
        const fenced=part.startsWith('```'),node=document.createElement(fenced?'pre':'div');
        node.textContent=fenced?part.replace(/^```(?:[\w+-]+\n)?/,'').replace(/```$/,''):part;
        card.append(node);
      }
      const bar=document.createElement('div'),copyBtn=document.createElement('button'),share=document.createElement('button');
      bar.className='answer-actions';
      copyBtn.textContent=t.copy;copyBtn.onclick=async()=>{
        try{await navigator.clipboard.writeText(turn.a);copyBtn.textContent=t.copied}catch{status.textContent=t.error}
      };
      share.textContent=t.share;share.onclick=()=>{
        sharing=turn;$('#preview pre').textContent=turn.q+'\n\n'+turn.a;
        $('#note').value='';$('#preview [role=status]').textContent='';dialog.showModal();
      };
      bar.append(copyBtn,share);card.append(bar);result.append(card);
    }
  }
  const signedIn=()=>actor&&actor===Jnx.account().userId&&Jnx.account().status==='ready';
  function lock(on){$('#request').disabled=on;$('#follow button').disabled=on;$('#lang').disabled=on;renderOffer()}
  // This is the original spending account. Never debit the contribution wallet.
  let offer=null,legacy=null,shopState='',redeemed=false;
  const canExchange=()=>signedIn()&&offer&&legacy>=25&&remaining!==-2&&!$('#request').disabled;
  function renderOffer(){
    const t=text(),notice=!signedIn()?'login':remaining===-2?'noNeed':shopState;
    $('#legacy-balance').textContent=legacy===null?'':t.balance+' '+legacy;
    $('#exchange-status').textContent=(redeemed?t.redeemed+' ':'')+(t[notice]||'');
    $('#exchange').hidden=!offer||remaining===-2;
    $('#exchange').disabled=!canExchange();
    $('#refresh-shop').hidden=!signedIn()||remaining===-2||!['insufficient','shopError','uncertain','unavailable'].includes(notice);
  }
  async function loadShop(success=false){
    if(!signedIn()||remaining===-2||shopState==='checking'||shopState==='redeeming'){renderOffer();return}
    const current=revision;
    offer=null;legacy=null;shopState='checking';redeemed=success;renderOffer();
    try{
      const {data,error}=await Jnx.codeLab.shop();
      if(current!==revision||!signedIn())return;
      if(error||data?.balance==null||!Number.isFinite(Number(data.balance)))throw Error();
      legacy=Number(data.balance);
      offer=data.items?.find(x=>x.title==='Code Lab 临时输入次数'&&x.is_active===true&&Number(x.price)===25&&x.id!=null);
      shopState=!offer?'unavailable':legacy<25?'insufficient':'';
    }catch{if(current!==revision)return;shopState='shopError'}
    renderOffer();
  }
  quota.ontoggle=()=>{if(quota.open&&!offer)loadShop()};
  function openQuota(){
    if(location.hash!=='#quota')return;
    quota.open=true;quota.scrollIntoView({block:'nearest'});
  }
  addEventListener('hashchange',openQuota);
  $('#refresh-shop').onclick=()=>loadShop();
  $('#exchange').onclick=()=>{if(canExchange())confirmQuota.showModal()};
  $('#cancel-quota').onclick=()=>confirmQuota.close();
  $('#redeem-quota').onclick=async()=>{
    if(!confirmQuota.open||!canExchange())return;
    const current=revision,id=offer.id;
    confirmQuota.close();offer=null;shopState='redeeming';redeemed=false;lock(true);
    try{
      const {error,data}=await Jnx.codeLab.redeem(id);
      if(current!==revision||!signedIn())return;
      if(error||data===false||data?.success===false)throw Error();
      shopState='';await loadShop(true);
    }catch{
      if(current===revision){shopState='uncertain';legacy=null;renderOffer()}
    }finally{if(current===revision)lock(false)}
  };
  async function submit(follow){
    if($('#request').disabled)return;
    const field=$(follow?'#question':'#source'),input=field.value.trim(),t=text();
    if(!input){field.focus();status.textContent=t.empty;return}
    if(!signedIn()){status.textContent=t.login;status.scrollIntoView({block:'nearest'});return}
    const current=revision;
    lock(true);status.textContent=t.loading;
    try{
      const history=follow?turns.slice(-3).flatMap(({q,a})=>[{role:'user',content:q.slice(0,5000)},{role:'assistant',content:a.slice(0,6000)}]):[];
      const {data,error}=await Jnx.codeLab.analyze({mode,depth,language,input,history});
      if(error){
        const detail=await error.context?.json?.().catch(()=>null);
        if(current===revision)status.textContent=detail?.error||t.error;
        return;
      }
      if(!signedIn()||current!==revision)return;
      if(typeof data?.analysis!=='string'){status.textContent=data?.error||t.error;return}
      turns=(follow?turns:[]).concat({q:input,a:data.analysis});
      remaining=data.remaining;status.textContent='';$('#question').value='';render();
      result.lastElementChild.scrollIntoView({block:'nearest'});
    }catch{if(current===revision)status.textContent=t.error}
    finally{if(current===revision)lock(false)}
  }
  $('#analyze').onclick=()=>submit(false);
  $('#follow').onsubmit=e=>{e.preventDefault();submit(true)};
  $('#lang').onclick=()=>{language=language==='zh'?'en':'zh';status.textContent='';render()};
  for(const b of document.querySelectorAll('[data-mode],[data-depth]'))b.onclick=()=>{
    if(b.dataset.mode&&mode!==b.dataset.mode){
      mode=b.dataset.mode;turns=[];$('#question').value='';status.textContent='';
    }
    if(b.dataset.depth)depth=b.dataset.depth;
    render();
  };
  $('#cancel').onclick=()=>dialog.close();
  $('#send').onclick=async()=>{
    if(!sharing||!signedIn())return;
    const turn=sharing,msg=$('#preview [role=status]'),current=revision;
    $('#send').disabled=true;
    try{
      const {error}=await Jnx.codeLab.share({p_question:turn.q,p_answer:turn.a,p_note:$('#note').value});
      if(current!==revision||turn!==sharing)return;
      if(error){msg.textContent=text().error;return}
      dialog.close();status.textContent=text().sent;
    }catch{msg.textContent=text().error}
    finally{$('#send').disabled=false}
  };
  function session(){
    const next=Jnx.account().status==='ready'?Jnx.account().userId:null;
    if(next===actor)return;
    if(actor&&next!==actor){
      revision++;turns=[];remaining=sharing=null;dialog.close();confirmQuota.close();
      offer=legacy=null;shopState='';redeemed=false;
      for(const el of document.querySelectorAll('textarea'))el.value='';
      $('#preview pre').textContent=status.textContent='';lock(false);render();
    }
    actor=next;renderOffer();
    if(actor&&quota.open)loadShop();
  }
  Jnx.watch([],session);session();render();openQuota();
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
