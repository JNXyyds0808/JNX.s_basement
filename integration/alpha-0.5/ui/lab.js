'use strict';
const lessons=[
 ['数组越界','int[] a = {3, 1, 4, 2};\nint sum = 0;\nfor (int i = 0; i <= a.length; i++) {\n    sum += a[i];\n}\nSystem.out.println(sum);'],
 ['条件与循环','int n = 7;\nwhile (n > 0) {\n    if (n % 2 == 0) {\n        System.out.println(n);\n    }\n    n--;\n}'],
 ['字符串','String word = "JNX Studio";\nint cut = word.indexOf(" ");\nif (cut > 0) {\n    System.out.println(word.substring(0, cut));\n} else {\n    System.out.println(word);\n}'],
 ['方法','static int sum(int[] values) {\n    int total = 0;\n    for (int i = 0; i < values.length; i++) {\n        total += values[i];\n    }\n    return total;\n}\nint[] a = {3, 1, 4, 2};\nSystem.out.println(sum(a));']
];
const hintText=['数组的合法下标从 0 开始，长度为 n 的数组最后一个下标是 n−1。','对只有一个元素的数组单步运行。进入循环体第二次会发生什么？','将 i <= a.length 改为 i < a.length，再用空数组复测。'];
function lab(noteId){
 const note=state.notes.find(n=>n.id===noteId);
 main.innerHTML=heading('CODE LAB　 /　 JAVA','执行工作台')+`<div class="row">
 <div class="bar">${lessons.map((x,i)=>`<button data-sample="${i}">${x[0]}</button>`).join('')}</div>
 <a class="link" href="${Backend.ai}">${Backend.preview?'模拟 AI 对话':'原版 Code Lab'} ↗</a></div>
 <details class="help"><summary>Java 子集演算 · 支持范围和执行限制</summary>
 <p>支持 int、boolean、String、一维数组、if / else、for、while、方法与有限递归。字符串支持 length、equals、substring、indexOf。可以输入片段或含 main 的类。</p>
 <p>不支持导包、对象、浮点数、字符、泛型、文件和网络、增强 for、break、重载、未初始化变量等。此工具按实际路径演算，不做完整编译检查。每次独立运行，最多 900 步轨迹、20 层方法、24,000 次演算、2 秒。${Backend.preview?'AI 回复为模拟。':'调用 AI 仍需在原页手动确认。'}</p></details>
 <div class="grid console"><section class="panel"><div class="row"><small>JAVA　 /　编辑器</small><span id="count"></span></div>
 <textarea aria-label="Java 代码" id="source" spellcheck="false" autocapitalize="off" autocorrect="off" maxlength="9000"></textarea>
 <div class="bar"><button class="cta" id="run">运行</button><button id="start">单步</button><button id="carry">${Backend.preview?'带入模拟分析':'复制并打开分析'}</button></div></section>
 <section class="panel" id="watch"></section></div>
 <section class="panel section"><div class="row"><h2>边界练习</h2><button id="tests">检查 4 组输入</button></div>
 <p>修复数组越界，输出数组 a 的元素和。练习保留 int[] a = {…}; 声明，用不同的输入检查同一段代码。</p>
 ${note?.data?.source?'<button id="compare">与手记原版对照复测</button>':''}<div id="results"></div><div class="item"><div class="row"><b>解题提示　${state.hints}/3</b><a href="#points" class="link">积分解锁 ↗</a></div>
 ${hintText.slice(0,state.hints).map(x=>`<p>${x}</p>`).join('')}</div></section>`;
 const src=$('#source'),jobs=new Set();
 src.value=note?.data?.source||read('java',lessons[0][1]);
 let pos,steps,version=0;
 function execute(code){
   return new Promise((resolve,reject)=>{
     const w=new Worker('trace.js');jobs.add(w);
     const done=r=>{clearTimeout(timer);w.terminate();jobs.delete(w);resolve(r)};
     const timer=setTimeout(()=>done([{line:1,error:true,msg:'运行超时，已终止。',env:{},output:''}]),2000);
     w.onmessage=e=>done(e.data);
     w.onerror=()=>done([{line:1,error:true,msg:'浏览器无法启动演算进程。',env:{},output:''}]);
     w.postMessage(code);
   });
 }
 function cancel(){version++;jobs.forEach(w=>w.terminate());jobs.clear()}
 cleanup=cancel;
 function move(i){
   pos=Math.max(0,Math.min(i,steps.length-1));
   const f=steps[pos],before=steps[pos-1]?.env||{},pairs=Object.entries(f.env);
   $('#watch').innerHTML=`<div class="row"><small>STEP　${pos+1} / ${steps.length}</small><button id="locate">定位 L${f.line}</button></div>
   <pre>${esc(src.value.split('\n')[f.line-1]||'')}</pre>
   <strong class="${f.error?'warn':''}">${esc(f.msg)}</strong>
   <div class="vars">${pairs.map(([k,v])=>`<code class="${before[k]!==v?'fresh':''}">${esc(k)}　${esc(v)}</code>`).join('')||'<small>当前作用域无变量</small>'}</div>
   <small>输出${f.error?' · 已中止':''}</small><pre>${esc(f.output||'—')}</pre>
   <input id="timeline" type="range" aria-label="执行进度" min="0" max="${steps.length-1}" value="${pos}">
   <div class="bar"><button id="prev" ${!pos?'disabled':''}>上一步</button><button id="next" ${pos===steps.length-1?'disabled':''}>下一步</button><button id="capture">存入手记</button></div>`;
   bind('#timeline',el=>move(+el.value),'change');
   bind('#prev',()=>move(pos-1));bind('#next',()=>move(pos+1));
   bind('#locate',()=>{
     const lines=src.value.split('\n'),offset=lines.slice(0,f.line-1).join('\n').length+(f.line>1?1:0);
     src.focus();src.setSelectionRange(offset,offset+(lines[f.line-1]?.length||0));src.scrollTop=Math.max(0,(f.line-4)*parseFloat(getComputedStyle(src).lineHeight));
   });
   bind('#capture',()=>saveNote('Java · 第 '+f.line+' 行',f.msg+'　'+JSON.stringify(f.env).slice(0,1800),'#lab',{source:src.value,pos}));
 }
 const count=()=>$('#count').textContent=src.value.split('\n').length+' 行';
 async function run(index){
   cancel();const n=version;count();put('java',src.value);
   $('#watch').textContent='正在演算…';
   const frames=await execute(src.value);
   if(n!==version)return;
   steps=frames;move(index??frames.length-1);
 }
 bind('#source',()=>{cancel();count();$('#watch').textContent='代码已修改，请重新运行。';$('#results').innerHTML=''},'input');
 bind('#run',()=>run());bind('#start',()=>run(0));
 bind('[data-sample]',el=>{src.value=lessons[+el.dataset.sample][1];$('#results').innerHTML='';return run()});
 bind('#carry',async()=>{
   if(Backend.preview)sessionStorage.setItem('jnx05-code',src.value);
   else await navigator.clipboard.writeText(src.value);
   location.href=Backend.ai;
 });
 bind('#tests,#compare',async el=>{
   cancel();
   const pattern=/int\s*\[\]\s+a\s*=\s*\{[\s,\d-]*\}\s*;/;
   const sources=el.id==='compare'?[note.data.source,src.value]:[src.value];
   Rules.check(sources.every(s=>pattern.test(s)),'请保留练习中的数组 a 声明');
   const n=version,items=[['3, 1, 4, 2','10'],['-3','-3'],['4, 8','12'],['','0']];
   $('#results').textContent='正在检查…';
   const results=[];
   for(const [values,expected] of items){
     const outcomes=[];
     for(const code of sources){
       const f=(await execute(code.replace(pattern,'int[] a = {'+values+'};'))).at(-1);
       if(version!==n)return;
       const ok=!f.error&&f.output.trim()===expected;
       outcomes.push({ok,msg:ok?'通过':f.error?'L'+f.line+' · '+f.msg:'实际 '+f.output.slice(0,50)});
     }
     const final=outcomes.at(-1);
     const diff=outcomes.length===1?'':outcomes[0].ok===final.ok?'结果状态相同':final.ok?'本次修复':'新增失败';
     results.push(`<div class="item"><div class="row"><code>[${values}]</code>预期 ${expected}<b class="${!final.ok?'warn':''}">${diff}</b></div>
       ${outcomes.map((r,i)=>`<p class="${r.ok?'':'warn'}">${i===0&&sources.length===2?'原版':'当前'} · ${esc(r.msg)}</p>`).join('')}</div>`);
   }
   $('#results').innerHTML=results.join('');
 });
 run(note?.data?.pos);
}
