'use strict';
// Parse a bounded Java subset into an AST. No eval, native calls, network or file access.
function traceJava(source){
 const frames=[],methods=new Map(),scopes=[new Map()],output=[];
 let at=0,steps=0,line=1,depth=0,allocated=0,traceSize=0;
 const error=(why,n=line)=>{throw Object.assign(Error(why),{line:n})};
 const check=(ok,msg)=>{if(!ok)error(msg)};
 const tick=()=>check(++steps<=24000,'超过运算预算，请检查循环条件');
 const limit=(s,n=2048)=>{check(s.length<=n,'结果过长');return s};
 const display=v=>v&&v.items?'['+v.items.map(x=>String(x)).join(', ')+']':String(v);
 function record(msg){
   const env=Object.create(null);
   for(let i=scopes.length-1;i>=0;i--){
     for(const [k,v] of scopes[i])if(!(k in env))env[k]=display(v.value).slice(0,150);
     if(scopes[i].method)break;
   }
   const f={line,msg,env,output:output.join('')};
   traceSize+=JSON.stringify(f).length;
   check(frames.length<900&&traceSize<=900000,'轨迹超过 900 步或 900 KB，已停止');
   frames.push(f);
 }
 try{
   check(typeof source==='string'&&source.length<=9000&&source.trim(),'请输入 1 到 9000 个字符');
   const tokens=[];
   const rx=/\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\["\\nrt])*"|[A-Za-z_$][\w$]*|\d+|\+\+|--|[+\-*/%!=<>]=|&&|\|\||[{}()[\].,;+\-*/%=<>!]/y;
   while(at<source.length){
     rx.lastIndex=at;
     const m=rx.exec(source);
     if(!m)error('暂不支持此符号或字符串转义');
     const t=m[0];
     if(!/^\s|^\/[/*]/.test(t))tokens.push({t,line});
     line+=t.split('\n').length-1;at=rx.lastIndex;
   }
   tokens.push({t:'',line});at=0;
   const token=(i=0)=>tokens[at+i]||tokens.at(-1);
   const peek=(i=0)=>token(i).t;
   const take=()=>{line=token().line;if(!peek())error('代码意外结束');return tokens[at++].t};
   const eat=t=>peek()===t&&(take(),true);
   const need=t=>{if(!eat(t))error('需要 '+t+'，这里遇到 '+(peek()||'文件末尾'),token().line)};
   const ident=()=>{const s=take();check(/^[A-Za-z_$][\w$]*$/.test(s)&&!['int','boolean','String','double','void','true','false','class','return','if','else','for','while','new','null','public','static','switch','break','continue','long','char','var'].includes(s),'需要标识符，暂不支持 '+s);return s};
   const types=['int','String','boolean'];
   function type(){
     const t=take();check([...types,'void'].includes(t),'暂不支持类型 '+t);
     if(eat('[')){need(']');return t+'[]'}return t;
   }
   function list(end,fn){
     const a=[];
     if(!eat(end)){do{a.push(fn())}while(eat(','));need(end)}
     return a;
   }
   const weight=new Map([['||',1],['&&',2],['==',3],['!=',3],['<',4],['>',4],['<=',4],['>=',4],['+',5],['-',5],['*',6],['/',6],['%',6]]);
   function expr(min=0){
     const n=token().line,t=peek();let x;
     if(eat('(')){x=expr();need(')')}
     else if(['!','-','+'].includes(t))x={k:'unary',op:take(),a:expr(7)};
     else if(eat('new')){
       const arrayType=take();check(types.includes(arrayType),'仅支持一维基础数组');need('[');
       if(eat(']')){need('{');x={k:'array',type:arrayType,values:list('}',expr)}}
       else{x={k:'array',type:arrayType,size:expr()};need(']')}
     }else if(t.startsWith('"'))x={k:'literal',v:JSON.parse(take())};
     else if(/^\d/.test(t)){take();check(+t<=2147483647&&!/^0\d/.test(t),'仅支持十进制 int');x={k:'literal',v:+t}}
     else if(t==='true'||t==='false')x={k:'literal',v:take()==='true'};
     else{
       const name=ident();
       x=eat('(')?{k:'call',name,args:list(')',expr)}:{k:'var',name};
     }
     x.n=n;
     while(true){
       if(eat('[')){x={k:'index',base:x,i:expr(),n};need(']')}
       else if(eat('.')){
         const name=ident();x={k:'property',base:x,name,args:eat('(')?list(')',expr):null,n};
       }else if((weight.get(peek())||0)>min){
         const op=take();x={k:'binary',op,a:x,b:expr(weight.get(op)),n};
       }else break;
     }
     return x;
   }
   function simple(){
     const n=token().line;
     if(types.includes(peek())){
       const typ=type(),name=ident();need('=');
       const a=eat('{')?{k:'array',type:typ.slice(0,-2),values:list('}',expr),n}:expr();
       return {k:'declare',typ,name,a,n};
     }
     if(peek()==='System'&&peek(1)==='.'){
       take();need('.');need('out');need('.');
       const fn=take();check(['print','println'].includes(fn),'仅支持 print 和 println');need('(');
       const args=list(')',expr);check(args.length<=1&&(args.length||fn==='println'),'打印参数错误');
       return {k:'print',fn,a:args[0],n};
     }
     const pre=['++','--'].includes(peek())?take():null;
     const target=expr();
     if(target.k==='call')return {k:'invoke',target,n};
     const op=pre||take();
     check(['=','+=','-=','*=','/=','%=','++','--'].includes(op),'暂不支持这条语句或赋值方式');
     return {k:'assign',target,op,a:['++','--'].includes(op)?null:expr(),n};
   }
   function block(){
     const items=[];while(!eat('}'))items.push(statement());return {k:'block',items};
   }
   function statement(){
     const n=token().line;
     if(eat('{'))return block();
     if(eat('if')){
       need('(');const cond=expr();need(')');return {k:'if',cond,yes:statement(),no:eat('else')?statement():null,n};
     }
     if(eat('while')){need('(');const cond=expr();need(')');return {k:'loop',cond,body:statement(),n}}
     if(eat('for')){
       need('(');const start=simple();need(';');const cond=expr();need(';');const next=simple();need(')');
       return {k:'loop',start,cond,next,body:statement(),n};
     }
     if(eat('return')){const a=peek()===';'?null:expr();need(';');return {k:'return',a,n}}
     const s=simple();need(';');return s;
   }
   const program=[];
   const wrapped=peek()==='class'||(peek()==='public'&&peek(1)==='class');
   if(wrapped){eat('public');need('class');ident();need('{')}
   while(peek()&&!(wrapped&&peek()==='}')){
     if(['static','public','private'].includes(peek())||([...types,'void'].includes(peek())&&peek(2)==='(')){
       const n=token().line;
       if(!eat('public'))eat('private');eat('static');
       const typ=type(),name=ident();need('(');
       const args=list(')',()=>({typ:type(),name:ident()}));
       check(!methods.has(name),'暂不支持方法重载');
       need('{');methods.set(name,{typ,name,args,body:block(),n});
     }else{check(!wrapped,'类内仅支持方法定义');program.push(statement())}
   }
   if(wrapped)need('}');check(!peek(),'类外有未识别内容');
   const isArr=v=>typeof v==='object'&&v!==null&&Array.isArray(v.items);
   function expect(v,t){
     check(t==='void'?v===undefined:t==='int'?Number.isInteger(v):t==='String'?typeof v==='string':t==='boolean'?typeof v==='boolean':isArr(v)&&v.type+'[]'===t,'类型不符，预期 '+t);
     return v;
   }
   function find(name,optional=false){
     for(let i=scopes.length-1;i>=0;i--){
       if(scopes[i].has(name))return scopes[i].get(name);
       if(scopes[i].method)break;
     }
     if(!optional)error('未声明变量 '+name);
   }
   function define(typ,name,value){
     check(!find(name,true),'变量已存在 '+name);scopes.at(-1).set(name,{typ,value:expect(value,typ)});
   }
   function reference(x){
     if(x.k==='var')return find(x.name);
     check(x.k==='index','需要变量或数组元素');
     const base=calc(x.base),i=expect(calc(x.i),'int');check(isArr(base),'只能按下标访问数组');
     check(i>=0&&i<base.items.length,'数组越界 · 下标 '+i+'，长度 '+base.items.length+'。检查循环上界。');
     return {typ:base.type,get value(){return base.items[i]},set value(v){base.items[i]=v}};
   }
   function binary(a,op,b){
     if(op==='+'&&(typeof a==='string'||typeof b==='string')){
       check(!isArr(a)&&!isArr(b)&&a!==undefined&&b!==undefined,'无法拼接数组或 void');return limit(String(a)+String(b));
     }
     if(op==='=='||op==='!='){
       check(typeof a===typeof b&&['number','boolean'].includes(typeof a),'只比较 int 或 boolean，字符串请用 equals');
       return op==='=='?a===b:a!==b;
     }
     expect(a,'int');expect(b,'int');
     if(['%','/'].includes(op)&&b===0)error('除数为零');
     return ({'+':(a+b)|0,'-':(a-b)|0,'*':Math.imul(a,b),'/':Math.trunc(a/b)|0,'%':(a%b)|0,'<':a<b,'>':a>b,'<=':a<=b,'>=':a>=b})[op];
   }
   function invoke(name,args){
     const m=methods.get(name);check(m&&args.length===m.args.length,'未知方法或参数数量不符 '+name);
     check(++depth<=20,'方法调用超过 20 层');
     const locals=new Map();locals.method=true;scopes.push(locals);
     m.args.forEach((p,i)=>define(p.typ,p.name,args[i]));
     line=m.n;record('进入 '+name);
     const r=run(m.body);expect(r?.value,m.typ);scopes.pop();depth--;return r?.value;
   }
   function calc(x){
     tick();line=x.n;
     switch(x.k){
       case 'literal':return x.v;
       case 'var':case 'index':return reference(x).value;
       case 'array':{
         const n=x.size?expect(calc(x.size),'int'):x.values.length;
         check(types.includes(x.type)&&n>=0&&n<=300&&(allocated+=n)<=3000,'数组类型或长度超出范围（每个 0–300 个元素）');
         check(x.values||x.type!=='String','请显式初始化 String[]');
         const items=x.values?x.values.map(y=>expect(calc(y),x.type)):Array(n).fill(x.type==='int'?0:false);
         return {type:x.type,items};
       }
       case 'call':return invoke(x.name,x.args.map(calc));
       case 'unary':{
         const v=calc(x.a);if(x.op==='!')return !expect(v,'boolean');
         expect(v,'int');return x.op==='-'?(-v)|0:v;
       }
       case 'binary':{
         const a=calc(x.a);
         if(x.op==='&&')return expect(a,'boolean')&&expect(calc(x.b),'boolean');
         if(x.op==='||')return expect(a,'boolean')||expect(calc(x.b),'boolean');
         const b=calc(x.b);line=x.n;return binary(a,x.op,b);
       }
       case 'property':{
         const v=calc(x.base),args=x.args?.map(calc);
         if(isArr(v)&&x.name==='length'&&!args)return v.items.length;
         expect(v,'String');check(args,'字符串方法需要括号');
         if(x.name==='length'&&!args.length)return v.length;
         if(x.name==='equals'&&args.length===1)return v===expect(args[0],'String');
         if(x.name==='indexOf'&&args.length===1)return v.indexOf(expect(args[0],'String'));
         if(x.name==='substring'&&[1,2].includes(args.length)){
           const start=expect(args[0],'int'),end=args.length===1?v.length:expect(args[1],'int');
           check(start>=0&&end<=v.length&&start<=end,'substring 下标越界');return v.slice(start,end);
         }
         error('不支持该字符串方法或参数 '+x.name,x.n);
       }
       default:error('未知表达式');
     }
   }
   function run(s){
     tick();line=s.n||line;
     if(s.k==='block'){
       scopes.push(new Map());let r;
       for(const st of s.items){r=run(st);if(r)break}
       scopes.pop();return r;
     }
     if(s.k==='loop'){
       scopes.push(new Map());if(s.start)run(s.start);
       let r;
       while(true){
         const yes=expect(calc(s.cond),'boolean');line=s.n;record(yes?'进入循环':'退出循环');if(!yes)break;
         r=run(s.body);if(r)break;if(s.next)run(s.next);
       }
       scopes.pop();return r;
     }
     if(s.k==='if'){
       const yes=expect(calc(s.cond),'boolean');line=s.n;record(yes?'条件成立':'条件不成立');
       const branch=yes?s.yes:s.no;return branch?run(branch):undefined;
     }
     if(s.k==='return'){
       check(depth>0,'return 仅用于方法内');const value=s.a?calc(s.a):undefined;line=s.n;record('返回 '+(value===undefined?'':display(value)));return {value};
     }
     if(s.k==='declare')define(s.typ,s.name,calc(s.a));
     else if(s.k==='assign'){
       const ref=reference(s.target),a=ref.value,rhs=s.a?calc(s.a):1;
       if(!s.a)expect(a,'int');
       ref.value=expect(s.op==='='?rhs:binary(a,s.op[0],rhs),ref.typ);
     }else if(s.k==='print'){
       const v=s.a?calc(s.a):'';check(v!==undefined&&!isArr(v),'不能直接打印 void 或数组');
       output.push(display(v)+(s.fn==='println'?'\n':''));limit(output.join(''),4000);
     }else if(s.k==='invoke')calc(s.target);
     line=s.n;record('执行第 '+line+' 行');
   }
   if(methods.has('main')){
     check(!program.length,'有 main 时请把语句放入方法体内');
     const m=methods.get('main');check(m.typ==='void','main 返回值应为 void');
     invoke('main',m.args.length?[{type:'String',items:[]}]:[]);
   }else{check(program.length,'请提供 main 或可运行的调用语句');program.forEach(run)}
   check(frames.length,'没有可执行的语句');
 }catch(e){
   frames.push({error:true,line:e.line||line,msg:e instanceof RangeError?'表达式嵌套过深':e.message,env:frames.at(-1)?.env||{},output:frames.at(-1)?.output||''});
 }
 return frames;
}
if(typeof module!=='undefined')module.exports=traceJava;
else self.onmessage=e=>self.postMessage(traceJava(e.data));
