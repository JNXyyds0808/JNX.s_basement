'use strict';
const Rules = (() => {
  const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
  function check(value, message='数据格式不正确') {
    if (!value) throw Error(message);
  }
  function media(book) {
    return [book.cover, ...book.chapters.flatMap(c=>c.pages)].filter(Boolean);
  }
  function revise(prev, input, action, exists) {
    const {id, title, intro, rev, cover, chapters} = input;
    check(uuid(id) && (prev?.draft.rev || 0) === rev, '版本冲突，请重新载入');
    check(['save','publish','hide'].includes(action));
    check(typeof title==='string' && title.trim() && title.length<=80,'请填写系列名称');
    check(typeof intro==='string' && intro.length<=900 && (!cover || uuid(cover)));
    check(Array.isArray(chapters) && chapters.length<=300 && new Set(chapters.map(c=>c.id)).size===chapters.length);
    const draft = {id, title:title.trim(), intro, cover:cover||'', rev:rev+1, chapters:chapters.map(c=>{
      check(uuid(c.id) && typeof c.title==='string' && c.title.trim() && c.title.length<=80,'请填写章节名称');
      check(Array.isArray(c.pages) && c.pages.length<=600 && c.pages.every(uuid));
      return {id:c.id,title:c.title.trim(),pages:[...c.pages],included:c.included===true};
    })};
    check(media(draft).every(exists),'有尚未上传的图片');
    Object.assign(draft,{kind:input.kind||'comic',body:input.body||'',link:input.link||''});
    let released = prev?.released || null;
    if(action==='hide') released=null;
    if(action==='publish'){
      const visible=draft.chapters.filter(c=>c.included);
      check(draft.kind!=='comic'||visible.length && visible.every(c=>c.pages.length),'请勾选要发布的章节，并为每话上传页面');
      const now=new Date().toISOString();
      released={...draft,published:released?.published||now,chapters:visible.map(c=>({...c,published:released?.chapters.find(p=>p.id===c.id)?.published||now}))};
    }
    return {draft,released};
  }
  return {uuid,media,revise,check};
})();
