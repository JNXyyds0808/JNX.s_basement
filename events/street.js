// The database uses the first successful submission. The display clock never grants points.
if(document.documentElement.hasAttribute('data-pgn-test')){
  document.querySelector('#event-state').textContent='活动预演　/　12.27 — 01.02 · UTC';
  document.querySelector('#event-note').textContent='仅供试用。请用测试色卡，照片与积分不会写入正式网站。';
  for(const [path,title] of [['upload','试投一张'],['records','上传记录']]){
    const a=document.createElement('a');
    a.href=Jnx.journey.link('pgn/?show='+path);a.textContent=title;
    document.querySelector('.week-links').append(a);
  }
}else{
  function showPeriod(){
    const ended=Date.now()>=Date.parse('2027-01-03T00:00:00-05:00');
    document.querySelector('#event-state').textContent='街角征集周 · '+(ended?'已结束':'进行中')+'　12.27 — 01.02 · 美东时间';
    if(ended){
      document.querySelector('.week-rule b').textContent='已结束';
      document.querySelector('.week-rule span').textContent='征集周结束后仍可投稿，新增投稿不再计分。';
      document.querySelector('#event-note').textContent='美东时间 2026 年 12 月 27 日上线至 2027 年 1 月 2 日的有效投稿仍可复核。每个投稿日最多奖励一次，每次 10 积分，站主自审除外。';
    }
  }
  showPeriod();
  addEventListener('pageshow',showPeriod);
  document.addEventListener('visibilitychange',showPeriod);
}
