'use strict';
// Shared between the members-only feed and a single member's profile.
window.JnxMoments=(()=>{
  const mounts=new WeakMap();
  const el=(tag,style,text)=>{
    const node=document.createElement(tag);
    if(style)node.className=style;
    if(text!=null)node.textContent=text;
    return node;
  };
  function button(style,label,handler){
    const node=el('button',style,label);
    node.type='button';
    node.onclick=handler;
    return node;
  }
  function icon(name){
    const paths={
      like:'M12 20.5 4 13C-2 6.5 6-1 12 5.8 18-1 26 6.5 20 13Z',
      comment:'M3 7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-6l-5 3v-3a4 4 0 0 1-3-4ZM7 9h10M7 13h6',
      close:'M6 6l12 12M6 18 18 6',previous:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7'
    };
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[name]);svg.append(path);
    return svg;
  }
  function date(iso){
    const d=new Date(iso);
    const t=el('time','mo-time');
    t.dateTime=iso;
    t.textContent=d.toLocaleString('zh-CN',{year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric',
      month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
    return t;
  }
  function note(msg){const p=el('p','mo-note',msg);p.setAttribute('role','status');return p}

  // Keep image work bounded while scrolling. Blobs live only as long as this feed.
  function gallery(root,active){
    const assets=new Map(),queue=[],urls=[];
    let inflight=0,showing=null;
    function start(){
      while(active()&&queue.length&&inflight<3){
        const {asset,resolve,reject}=queue.shift();
        inflight++;
        Jnx.six.image(asset).then(url=>{
          if(!active()){URL.revokeObjectURL(url);return}
          urls.push(url);resolve(url);
        }).catch(err=>{assets.delete(asset);reject(err)}).finally(()=>{inflight--;start()});
      }
    }
    function load(asset){
      if(!assets.has(asset)){
        const promise=new Promise((resolve,reject)=>queue.push({asset,resolve,reject}));
        assets.set(asset,promise);start();
      }
      return assets.get(asset);
    }
    const viewer=el('dialog','mo-viewer');
    viewer.setAttribute('aria-label','图片查看器');
    const photo=el('img'),position=el('span'),message=note('');
    const controls=el('div','mo-view-controls');
    function control(type,label,click){
      const b=button('',null,click);
      b.setAttribute('aria-label',label);b.append(icon(type));return b;
    }
    const prev=control('previous','上一张',()=>go(-1));
    const next=control('next','下一张',()=>go(1));
    const close=control('close','关闭大图',()=>viewer.close());
    controls.append(prev,position,next,close);viewer.append(photo,message,controls);root.append(viewer);
    viewer.onclose=()=>{showing=null;photo.removeAttribute('src')};
    viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
    viewer.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(e.key==='ArrowLeft'?-1:1)}
    };
    let touch;
    viewer.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null};
    viewer.ontouchend=e=>{
      if(!touch||window.visualViewport?.scale>1)return;
      const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
      if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.6)go(dx<0?1:-1);
      touch=null;
    };
    function go(delta){
      if(!showing)return;
      const {images,index}=showing,i=index+delta;
      if(images[i])open(images,i);
    }
    async function open(images,index){
      const view=showing={images,index};
      prev.disabled=!index;next.disabled=index===images.length-1;
      position.textContent=(index+1)+' / '+images.length;
      photo.hidden=true;message.hidden=false;message.textContent='正在读取图片…';
      if(!viewer.open)viewer.showModal();
      try{
        const url=await load(images[index]);
        if(showing!==view||!active())return;
        photo.alt='动态图片 '+(index+1);
        photo.src=url;photo.hidden=false;message.hidden=true;
        photo.onerror=()=>{photo.hidden=true;message.hidden=false;message.textContent='图片暂时无法显示'};
      }catch{if(showing===view)message.textContent='图片暂时无法读取，请稍后重试'}
    }
    const observer=new IntersectionObserver(entries=>{
      for(const {isIntersecting,target} of entries)if(isIntersecting){
        observer.unobserve(target);target.loadImage();
      }
    },{rootMargin:'320px'});
    function images(list){
      const grid=el('div','mo-images');
      grid.dataset.count=list.length;
      list.forEach((asset,i)=>{
        const thumb=button('mo-preview',null,()=>open(list,i));
        thumb.setAttribute('aria-label','放大第 '+(i+1)+' 张图片');
        const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';
        const retry=()=>{thumb.textContent='点击重试';thumb.onclick=thumb.loadImage;assets.delete(asset)};
        thumb.loadImage=async()=>{
          thumb.onclick=()=>open(list,i);thumb.replaceChildren(img);
          try{
            const url=await load(asset);
            if(!active())return;
            img.onerror=retry;img.src=url;
          }catch{retry()}
        };
        grid.append(thumb);observer.observe(thumb);
      });
      return grid;
    }
    function destroy(){
      observer.disconnect();queue.length=0;
      if(viewer.open)viewer.close();
      for(const url of urls)URL.revokeObjectURL(url);
    }
    return {images,destroy};
  }

  function mount(container,member,personal,onReady){
    mounts.get(container)?.();
    container.replaceChildren();
    if(personal&&!member)return ()=>{};
    const root=el('div','mo-stream'+(personal?' mo-on-profile':''));
    container.append(root);
    const active=()=>root.isConnected&&mounts.get(container)===destroy;
    let photos,actor,people,names,cursor;
    const posts=new Set();
    const feed=el('div','mo-list');
    const more=button('mo-more','查看更早的动态',loadMore);
    const feedback=note('正在读取动态…');
    const byId=id=>people.get(id)||{name:'成员',mark:'友'};
    function destroy(){
      if(mounts.get(container)!==destroy)return;
      mounts.delete(container);photos?.destroy();root.remove();
    }
    mounts.set(container,destroy);
    function memberLink(id,style){
      const link=el('a',style);
      link.href=Jnx.journey.link('profile/?member='+encodeURIComponent(id));
      return link;
    }
    function displayLabel(id){
      const label=el('strong','',names[id]||byId(id).name);
      label.dataset.author=id;
      return label;
    }
    function author(id,avatar){
      const p=byId(id);
      const link=memberLink(id,'mo-by');
      if(avatar){
        const mark=el('span','mo-avatar',p.mark||[...p.name][0]);
        mark.setAttribute('aria-hidden','true');
        if(p.image){
          const img=el('img');img.alt='';img.loading='lazy';
          img.onerror=()=>img.remove();img.src=p.image;mark.append(img);
        }
        link.append(mark);
      }
      const original=el('span','mo-original',p.name);original.hidden=!names[id];
      link.append(displayLabel(id),original);
      return link;
    }
    function aliasEditor(){
      const box=el('form','mo-alias');
      const label=el('label','', '私人备注');
      label.htmlFor='moment-alias';
      const badge=el('strong','mo-alias-label',names[member]||'');
      badge.hidden=!names[member];
      label.append(badge);
      const privacy=el('span','mo-note','只对你可见，@ 提及时仍用原名');
      const input=el('input');input.id='moment-alias';input.maxLength=30;input.placeholder='填写备注名';input.autocomplete='off';
      input.value=names[member]||'';input.setAttribute('aria-label','私人备注名');
      const submit=el('button','','保存');
      const state=note('');
      const fields=el('div','mo-line');fields.append(input,submit);
      label.append(privacy);
      box.append(label,fields,state);
      box.onsubmit=async e=>{
        e.preventDefault();
        if(submit.disabled)return;
        input.disabled=submit.disabled=true;
        const name=input.value.trim();
        try{
          await Jnx.six.call('alias',{member,name});
          if(!active())return;
          names[member]=name;input.value=name;badge.textContent=name;badge.hidden=!name;
          for(const strong of root.querySelectorAll('[data-author]')){
            if(strong.dataset.author!==member)continue;
            strong.textContent=name||byId(member).name;
            const original=strong.nextElementSibling;
            if(original?.classList.contains('mo-original'))original.hidden=!name;
          }
          state.textContent=name?'备注已保存':'备注已清除';
          window.dispatchEvent(new CustomEvent('jnx:alias',{detail:{member,name}}));
        }catch{state.textContent='备注保存失败，请稍后重试。'}
        finally{input.disabled=submit.disabled=false}
      };
      return box;
    }
    function post(item){
      const card=el('article','mo-post');
      const header=el('div','mo-post-head');
      header.append(author(item.member,true),date(item.created));
      card.append(header,el('h3','',item.title),el('p','mo-body',item.body));
      if(item.images.length)card.append(photos.images(item.images));
      const actions=el('div','mo-actions');
      const status=note('');
      // Older feeds only include a count. Never infer identities from the count.
      const voters=Array.isArray(item.liker_ids)?new Set(item.liker_ids):null;
      const likers=el('div','mo-likers'),list=el('div','mo-liker-names');
      likers.setAttribute('role','group');
      likers.setAttribute('aria-label','点赞成员');
      const limit=4;
      let expanded=false;
      const toggle=button('mo-liker-toggle',null,()=>{
        expanded=!expanded;
        paintNames();
      });
      likers.append(icon('like'),list,toggle);
      function paintNames(){
        likers.hidden=!voters?.size;
        if(likers.hidden){list.replaceChildren();return}
        const ids=voters.has(actor)?[actor,...[...voters].filter(id=>id!==actor)]:[...voters];
        list.replaceChildren(...ids.slice(0,expanded?ids.length:limit).map(id=>{
          const node=people.has(id)?memberLink(id,'mo-liker'):el('span','mo-liker');
          node.append(displayLabel(id));
          return node;
        }));
        toggle.hidden=ids.length<=limit;
        toggle.setAttribute('aria-expanded',String(expanded));
        toggle.textContent=toggle.hidden?'':expanded?'收起':'另 '+(ids.length-limit)+' 人';
      }
      const like=button('mo-like',null,async()=>{
        const liked=!item.liked;
        like.disabled=true;status.textContent='';
        try{
          await Jnx.six.call('like',{id:item.id,liked});
          if(!active())return;
          if(liked)voters?.add(actor);else voters?.delete(actor);
          item.likes=Math.max(0,item.likes+(liked?1:-1));item.liked=liked;paintLike();
        }catch{status.textContent='点赞未完成，请重试。'}
        finally{like.disabled=false}
      });
      function paintLike(){
        like.replaceChildren(icon('like'),document.createTextNode(item.likes||'赞'));
        like.setAttribute('aria-label',(item.liked?'取消点赞':'点赞')+'，已有 '+item.likes+' 个赞');
        like.setAttribute('aria-pressed',String(item.liked));
        paintNames();
      }
      paintLike();
      const thread=el('section','mo-thread');thread.hidden=true;
      const replies=el('div','mo-comments');
      function append(c){
        const row=el('div','mo-reply');
        row.append(author(c.member,false),el('p','',c.body));
        if(c.created)row.append(date(c.created));
        replies.append(row);
      }
      const editor=el('form','mo-line'),input=el('textarea');
      input.rows=1;input.required=true;input.maxLength=500;input.placeholder='写评论…';
      input.setAttribute('aria-label','评论内容');
      const submit=el('button','','发送');
      editor.append(input,submit);
      const comment=button('mo-comment',null,()=>{
        thread.hidden=!thread.hidden;
        comment.setAttribute('aria-expanded',String(!thread.hidden));
        if(!thread.hidden&&!replies.childElementCount)input.focus();
      });
      function paintComments(){
        comment.setAttribute('aria-expanded',String(!thread.hidden));
        // The feed includes only the latest 100 replies on a long thread.
        const count=item.comments.length;
        comment.replaceChildren(icon('comment'),document.createTextNode(count>=100?'100+':count||'评论'));
        comment.setAttribute('aria-label',count>=100?'查看最近的评论':'评论 '+count+' 条');
      }
      item.comments.forEach(append);paintComments();
      let request=crypto.randomUUID();
      input.oninput=()=>{request=crypto.randomUUID()};
      editor.onsubmit=async e=>{
        e.preventDefault();const body=input.value.trim();
        if(!body||submit.disabled)return;
        input.disabled=submit.disabled=true;status.textContent='';
        try{
          await Jnx.six.call('comment',{id:item.id,body,request});
          if(!active())return;
          const c={member:actor,body};
          item.comments.push(c);append(c);paintComments();input.value='';request=crypto.randomUUID();
        }catch(e){status.textContent=e.message==='评论太频繁，请稍后再试'?e.message:'评论发送失败，输入内容已保留。'}
        finally{input.disabled=submit.disabled=false}
      };
      actions.append(like,comment);thread.append(replies,editor);
      card.append(actions,likers,status,thread);
      return card;
    }
    function fill(data){
      if(data.actor!==actor)throw Error('Account changed');
      cursor=data.next;
      for(const item of data.posts){
        if(posts.has(item.id))continue;
        posts.add(item.id);feed.append(post(item));
      }
      more.hidden=cursor==null;
      feedback.textContent=posts.size?'':personal?'还没有发布动态。':'暂时还没有动态。';
      if(!posts.size)feedback.classList.add('mo-empty');
      onReady?.(data);
    }
    async function loadMore(){
      more.disabled=true;
      try{
        const data=await Jnx.six.call('feed',{member:member||undefined,before:cursor});
        if(active())fill(data);
      }catch{feedback.textContent='暂时无法读取更早的动态，请稍后重试。'}
      finally{more.disabled=false}
    }
    async function load(){
      root.replaceChildren(feedback);feedback.textContent='正在读取动态…';
      try{
        const [data,roster,aliases]=await Promise.all([
          Jnx.six.call('feed',member?{member}:{}),Jnx.six.roster(),Jnx.six.call('aliases',{})
        ]);
        if(!active())return;
        actor=data.actor;
        people=new Map(roster.map(p=>[p.id,p]));names=aliases.names;
        photos=gallery(root,active);
        if(personal){
          const panel=el('aside','mo-profile-rail');
          if(member!==actor)panel.append(aliasEditor());
          const link=el('a','mo-feed-link','前往动态中心 ↗');
          link.href=Jnx.journey.link('moments/');panel.append(link);
          root.append(panel);
        }
        const stream=el('div','mo-stack');
        if(personal)stream.append(el('h2','',member===actor?'我的动态':'个人动态'));
        stream.append(feed,feedback,more);
        root.append(stream);fill(data);
      }catch{
        if(!active())return;
        feedback.textContent='动态暂时无法读取。';
        root.replaceChildren(feedback,button('mo-more','重新载入',load));
      }
    }
    load();return destroy;
  }
  return {
    mountProfile:(container,member)=>mount(container,member,true),
    mountFeed:(container,member,onReady)=>mount(container,member,false,onReady)
  };
})();
