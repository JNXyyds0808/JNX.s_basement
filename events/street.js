// Stay read-only outside isolated walkthrough builds.
if(document.documentElement.hasAttribute('data-pgn-test')){
  document.querySelector('#event-state').textContent='活动预演　/　12.27 — 01.02 · UTC';
  document.querySelector('#event-note').textContent='仅供试用。请用测试色卡，照片与积分不会写入正式网站。';
  for(const [path,title] of [['upload','试投一张'],['records','上传记录']]){
    const a=document.createElement('a');
    a.href=Jnx.journey.link('pgn/?show='+path);a.textContent=title;
    document.querySelector('.week-links').append(a);
  }
}
