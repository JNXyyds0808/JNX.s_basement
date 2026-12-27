(()=>{
  'use strict';
  const find=id=>document.getElementById(id);
  const gate=find('mail-gate'),mailbox=find('mailbox'),letters=find('letters');
  const status=find('mail-status'),markAll=find('mark-all');
  const items=new Map();
  let actor;
  function node(tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    return el;
  }
  function refresh(){
    if(!actor)return;
    const count=JnxMail.unread(actor);
    status.textContent='更新来信 · '+(count?count+' 封未读':'全部已读');
    markAll.disabled=!count;
    for(const [letter,row] of items){
      row.querySelector('.unread').hidden=!JnxMail.isUnread(actor,letter);
    }
  }
  function makeLetter(letter){
    const row=node('details','letter');
    const summary=node('summary');
    const info=node('div','info');
    const label=node('div','label');
    const date=node('time',null,letter.date);
    date.dateTime=letter.date;
    label.append(node('span','number','Alpha '+letter.version),date,node('span','unread','未读'));
    info.append(label,node('strong',null,letter.title));
    summary.append(info,node('span','chevron'));
    const body=node('div','copy');
    for(const [title,content] of letter.sections){
      const p=node('p');
      p.append(node('b',null,title),document.createTextNode(content));
      body.append(p);
    }
    const links=node('div','actions');
    for(const [name,dest] of letter.links||[]){
      const link=node('a',null,name+' ↗');
      link.href=Jnx.journey.link(dest);
      links.append(link);
    }
    row.append(summary,body,links);
    row.addEventListener('toggle',()=>{
      if(!row.open||!row.isConnected)return;
      for(const other of items.values())if(other!==row)other.open=false;
      JnxMail.markRead(actor,letter.version);
      if(row.getBoundingClientRect().top<80)row.scrollIntoView({block:'start'});
    });
    items.set(letter,row);
    return row;
  }
  function render(){
    const session=Jnx.account();
    const user=session.status==='ready'?session.userId:null;
    if(user&&actor===user)return refresh();
    actor=user;
    mailbox.hidden=!actor;
    gate.hidden=!!actor;
    items.clear();
    letters.replaceChildren();
    if(!actor){
      gate.textContent=session.status==='loading'?'正在确认会话…':'请登录后查看系统来信。';
      return;
    }
    letters.append(...JnxMail.releases.map(makeLetter));
    refresh();
  }
  markAll.addEventListener('click',()=>JnxMail.markRead(actor));
  document.addEventListener('jnx:mail',refresh);
  Jnx.watch([],render);
  render();
})();
