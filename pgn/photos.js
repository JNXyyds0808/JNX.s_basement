// Read-only site adapter. No upload or identity endpoints are enabled in this build.
export function setup({$,actions,box,on}){
  function info(){
    box('街景征集','PROJECT GREAT NECK',`<p>投稿暂未开放。你可以先查看街道、建筑和补拍清单。</p>
      <a class="btn full" href="${Jnx.journey.link('events/')}">查看活动规则 ↗</a>`)
  }
  return {
    initial(){actions.innerHTML='<button class="primary" id="about-week">街景征集 · 筹备中</button>';on('#about-week',info)},
    detail(){ $('#ops').innerHTML='<p class="hint">只读地图 · 街景投稿筹备中</p>' }
  }
}
