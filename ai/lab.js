'use strict';
(()=>{
  const $=s=>document.querySelector(s);
  const copy={
    zh:{back:'← 返回首页',center:'AI 互动',debug:'Java 单步练习 ↗',problem:'题目解析',code:'代码分析',quick:'快速生成',hint:'思路与知识点',steps:'分步讲解',solution:'参考代码',label:'输入内容',placeholder:'粘贴中文或英文 Java 题目…',codeph:'粘贴 Java 代码…',quickph:'描述要生成的 Java 程序…',submit:'开始分析',generate:'生成代码',output:'分析结果',emptyView:'回答会显示在这里，你可以继续追问。',warning:'提交和追问会消耗 AI 额度及站点费用。',quota:'今日剩余次数',unlimited:'不限次数',follow:'继续追问',followph:'针对上次回答继续提问…',empty:'请输入题目或代码',login:'请先登录 JNX 账号',loading:'正在分析…',error:'请求未完成，请稍后再试。',copy:'复制',copied:'已复制',share:'分享至群聊',preview:'群聊分享预览',privacy:'群聊成员将看到完整问题与回答，请先移除私人信息。',note:'补充说明（可选）',cancel:'取消',send:'确认分享',sent:'已分享至群聊'},
    en:{back:'← Home',center:'AI Hub',debug:'Java practice ↗',problem:'Problem Help',code:'Code Review',quick:'Quick Generate',hint:'Hints & Concepts',steps:'Step by Step',solution:'Sample Solution',label:'Input',placeholder:'Paste a Java problem in English or Chinese…',codeph:'Paste Java code…',quickph:'Describe the Java program to generate…',submit:'Analyze',generate:'Generate code',output:'Response',emptyView:'Your response and follow-up questions will appear here.',warning:'Submissions and follow-ups use AI quota and incur site costs.',quota:'Remaining today',unlimited:'Unlimited',follow:'Ask Follow-up',followph:'Ask about the last answer…',empty:'Enter a question or code.',login:'Sign in to JNX first.',loading:'Analyzing…',error:'Request failed. Please try again.',copy:'Copy',copied:'Copied',share:'Share to chat',preview:'Preview group post',privacy:'Group members will see the full question and answer. Please remove private information.',note:'Optional note',cancel:'Cancel',send:'Confirm share',sent:'Shared to group chat.'}
  };
  let language='zh',mode='problem',depth='hint',turns=[],remaining=null,sharing,actor,revision=0;
  const text=()=>copy[language];
  const dialog=$('#preview'),result=$('#answers'),status=$('#status');
  function render(){
    const t=text();
    document.documentElement.lang=language==='zh'?'zh-CN':'en';
    $('#lang').textContent=language==='zh'?'EN':'中文';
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
    $('#quota').textContent=remaining===-2?t.unlimited:remaining==null?'':t.quota+' '+remaining+'/10';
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
  function lock(on){$('#request').disabled=on;$('#follow button').disabled=on;$('#lang').disabled=on}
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
    const next=Jnx.account().userId;
    if(actor&&next!==actor){
      revision++;turns=[];remaining=sharing=null;dialog.close();
      for(const el of document.querySelectorAll('textarea'))el.value='';
      $('#preview pre').textContent=status.textContent='';lock(false);render();
    }
    actor=next;
  }
  Jnx.watch([],session);session();render();
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
