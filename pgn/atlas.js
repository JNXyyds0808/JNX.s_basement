/* Screen projection is a tangent-scale sketch in WGS84 at Great Neck.
   All API positions remain [longitude, latitude]. Paths stay in metres. */
const X=84400,Y=111050, O=[-73.72626,40.78744]
export const project=([x,y])=>[(x-O[0])*X,(O[1]-y)*Y]
export const unproject=([x,y])=>[x/X+O[0],O[1]-y/Y]
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
const norm=(v,w)=>Math.hypot(v[0]-w[0],v[1]-w[1])
function near(p,a,b){
 const x=b[0]-a[0],y=b[1]-a[1],t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1),0,1)
 return [a[0]+x*t,a[1]+y*t]
}
function closest(p,segments){
 let d=Infinity,q
 for(const line of segments)for(let i=1;i<line.length;i++){
  const a=near(p,line[i-1],line[i]),n=norm(p,a)
  if(n<d){d=n;q=a}
 }
 return [d,q]
}
function prepare(f){
 const {geometry:g,properties:p}=f
 const flat=g.type==='Point'?[[g.coordinates]]:g.type==='MultiPolygon'?g.coordinates.flat():g.type==='LineString'?[g.coordinates]:g.coordinates
 const lines=flat.map(l=>l.map(project)),path=new Path2D()
 let x1=1e9,x2=-1e9,y1=1e9,y2=-1e9,len=0
 for(const line of lines){
  for(let j=0;j<line.length;j++){
   const [x,y]=line[j]
   if(j){path.lineTo(x,y);len+=norm(line[j-1],line[j])}else path.moveTo(x,y)
   x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2)
  }
  if(g.type.endsWith('Polygon'))path.closePath()
 }
 let center=[(x1+x2)/2,(y1+y2)/2]
 const hash=[...p.src].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,17)
 const w=p.k==='r'?(p.fcc==='A74'?3:[6,12,11,11,9.2,7.1,5][p.acc]||6):0
 if(p.k==='r')center=closest(center,lines)[1]
 return {...p,lines,path,x1,x2,y1,y2,len,center,hash,w}
}
function tile(size,draw){
 const el=document.createElement('canvas');el.width=el.height=size;draw(el.getContext('2d'),size)
 return el
}
const rng=(seed)=>()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
function textures(c){
 const r=rng(335)
 const grain=tile(180,(g,n)=>{
  for(let i=0;i<8600;i++){
   g.fillStyle=i%2?'rgba(67,62,55,.07)':'rgba(255,255,246,.15)'
   g.fillRect(r()*n,r()*n,1+r(),.45+r())
  }
 })
 const water=tile(84,(g,n)=>{
  g.fillStyle='#c9cdca';g.fillRect(0,0,n,n)
  for(let i=0;i<26;i++){
   let x=r()*n,y=r()*n
   g.strokeStyle=i%3?'#f6f5ed99':'#969e9a66'
   g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+5,y-2,x+7,y+1,x+12,y);g.stroke()
  }
 })
 const canopy=tile(158,(g,n)=>{
  g.fillStyle='#c9c9be';g.fillRect(0,0,n,n)
  for(let i=0;i<126;i++){
   const x=r()*n,y=r()*n,a=4+r()*10
   for(const q of [-n,0,n])for(const k of [-n,0,n]){
    const u=x+q,v=y+k
    if(u<-15||u>n+15||v<-15||v>n+15)continue
    g.fillStyle='#444b402a';g.beginPath();g.arc(u+1,v+2,a,0,6.29);g.fill()
    g.fillStyle=['#bcbdb2','#cccdc1','#c6c8bc','#d3d4c8'][i%4];g.strokeStyle='#6c716650';g.lineWidth=.85
    g.beginPath()
    for(let j=0;j<24;j++){const l=j*Math.PI/12,h=a*(.95+.08*Math.sin(l*7+i));g.lineTo(u+h*Math.cos(l),v+h*Math.sin(l))}
    g.closePath();g.fill();g.stroke()
    g.strokeStyle='#ffffff88';g.beginPath();g.arc(u,v,a*.73,3.45,4.96);g.stroke()
    g.fillStyle='#72766b88';g.fillRect(u-1,v,1.2,1.2)
   }
  }
 })
 const cross=tile(9,(g,n)=>{g.strokeStyle='#4b48442b';g.beginPath();g.moveTo(0,9);g.lineTo(9,0);g.stroke()})
 return [grain,water,canopy,cross].map(t=>c.createPattern(t,'repeat'))
}
// Bits: 1 photo coverage, 2 restored. Keep the same hue at both brightness levels.
export const hues={
 yellow:{label:'黄',base:'#eab745',bright:'#ffe38e',edge:'#895a12',paper:'#faebbc'},
 green:{label:'绿',base:'#44a374',bright:'#8ae4ae',edge:'#145b3d',paper:'#d2efde'},
 blue:{label:'蓝',base:'#458bc9',bright:'#92cffe',edge:'#205987',paper:'#d9ebfa'}
}
const defaults={building:'yellow',road:'blue'}
export class Atlas{
 constructor(canvas,geo,area){
  this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false})
  this.all=geo.features.map(prepare)
  this.byId=new Map(this.all.filter(f=>f.id).map(f=>[f.id,f]))
  this.roads=this.all.filter(f=>f.k==='r'&&f.public)
  this.poi=this.all.filter(f=>f.k==='poi')
  this.bound=area.boundary.map(project);this.extent=area.window
  this.paper=textures(this.ctx)
  this.x=0;this.y=0;this.selected=null;this.marked=new Set()
  this.photo=new Set();this.done=new Set();this.need=new Map();this.filter='all'
  this.setPalette()
  this.resize();this.station()
  this.interact()
  window.addEventListener('resize',()=>this.resize())
 }
 resize(){
  this.W=innerWidth;this.H=innerHeight;this.dpr=Math.min(2,devicePixelRatio)
  this.canvas.width=this.W*this.dpr;this.canvas.height=this.H*this.dpr
  this.min=Math.min((this.W-25)/7100,(this.H-65)/8800)*.78
  this.schedule()
 }
 setPalette(value){
  this.palette={}
  for(const key of Object.keys(defaults)){
   const choice=value?.[key]
   const hue=typeof choice==='string'&&Object.hasOwn(hues,choice)?choice:defaults[key]
   const {base,bright}=hues[hue]
   this.palette[key]={...hues[hue],hue,colors:key==='road'?['#e0dfd9',base,'#fff',bright]:['#b5b4ae',base,'#dcdbd6',bright]}
  }
  this.schedule()
 }
 setState(s){
  this.photo=new Set(s.photos);this.done=new Set(s.restored);this.need=new Map(s.needs.map(x=>[x.target,x.angle]))
  this.schedule()
 }
 status(f){return Number(this.photo.has(f.id))+2*Number(this.done.has(f.id))}
 match(f){return this.filter==='all'||(this.filter==='missing'&&!this.photo.has(f.id))||(this.filter==='ref'&&this.photo.has(f.id))||(this.filter==='3d'&&this.done.has(f.id))}
 get loc(){return unproject([this.x,this.y])}
 set loc(v){[this.x,this.y]=project(v)}
 screen=([x,y])=>[(x-this.x)*this.z+this.W/2,(y-this.y)*this.z+this.H/2]
 world=([x,y])=>[(x-this.W/2)/this.z+this.x,(y-this.H/2)/this.z+this.y]
 station(){
  this.z=clamp(Math.min(this.W/395,this.H/255),1.77,4.7)
  this.x=this.W<700?-6:-14;this.y=-8;this.schedule()
 }
 fit(){
  const valid=[...this.byId.values()],l=Math.min(...valid.map(f=>f.x1)),r=Math.max(...valid.map(f=>f.x2)),u=Math.min(...valid.map(f=>f.y1)),d=Math.max(...valid.map(f=>f.y2))
  this.z=Math.min((this.W-76)/(r-l),(this.H-180)/(d-u))
  this.x=(l+r)/2;this.y=(u+d)/2-14/this.z;this.schedule()
 }
 zoom(factor,pt=[this.W/2,this.H/2]){
  const [x,y]=this.world(pt);this.z=clamp(this.z*factor,this.min,18)
  const after=this.world(pt);this.x+=x-after[0];this.y+=y-after[1];this.schedule()
 }
 focus(f,z){
  this.z=z||Math.max(this.z,this.W<700?3.3:4.7)
  this.x=f.center[0];this.y=f.center[1]
  if(innerWidth<=740&&innerHeight>540)this.y+=this.H*.205/this.z
  else if(innerWidth>740||innerHeight<=540)this.x-=Math.min(176,this.W*.2)/this.z
  this.schedule()
 }
 streetView(f){
  let d=Infinity,p
  for(const t of f.public?[f]:this.roads){
   const [dd,q]=closest(f.center,t.lines)
   if(dd<d){d=dd;p=q}
  }
  if(d>350||!p)return ''
  const [x,y]=unproject(p),heading=d<.1?90:Math.round((360+Math.atan2(f.center[0]-p[0],p[1]-f.center[1])*180/Math.PI)%360)
  return 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+y.toFixed(7)+'%2C'+x.toFixed(7)+'&heading='+heading
 }
 hit(pt){
  const p=this.world(pt),[x,y]=p,c=this.ctx
  let chosen=null,best=Infinity;this.overlaps=[]
  c.save();c.resetTransform()
  for(const f of this.visible){
   if(!f.id||!this.match(f))continue
   if(f.k==='r'){
    const d=closest(p,f.lines)[0]*this.z
    if(d<Math.max(7,f.w*this.z*.62)&&d<best){chosen=f;best=d}
   }else if(c.isPointInPath(f.path,x,y,'evenodd')){this.overlaps.push(f)}
  }
  c.restore();this.overlaps.sort((a,b)=>a.area-b.area);return this.overlaps[0]||chosen
 }
 schedule(){
  if(this.frame)return
  this.frame=requestAnimationFrame(()=>{this.frame=null;this.paint();this.onchange?.()})
 }
 interact(){
  const el=this.canvas,pts=new Map(),at=e=>[e.clientX,e.clientY]
  let start,moved=false,mode=''
  el.onpointerdown=e=>{
   el.setPointerCapture(e.pointerId)
   start=at(e);pts.set(e.pointerId,start);moved=pts.size>1
   if(moved){mode='';this.lasso=null;return}
   if(this.drawMode){mode='lasso';this.lasso=[this.world(start)]}
   else if(this.pin&&norm(this.screen(this.pin),start)<36)mode='pin'
   else mode='pan'
  }
  el.onpointermove=e=>{
   if(!pts.has(e.pointerId))return
   const prev=pts.get(e.pointerId),p=at(e);pts.set(e.pointerId,p)
   if(norm(p,start)>4)moved=true
   if(pts.size===2){
    const b=[...pts.entries()].find(([id])=>id!==e.pointerId)[1]
    this.zoom(norm(p,b)/Math.max(1,norm(prev,b)),b);return
   }
   if(!moved)return
   if(mode==='lasso')this.lasso.push(this.world(p))
   else if(mode==='pin')this.pin=this.world(p)
   else {this.x+=(prev[0]-p[0])/this.z;this.y+=(prev[1]-p[1])/this.z}
   this.schedule()
  }
  el.onpointerup=e=>{
   if(!pts.delete(e.pointerId))return
   if(pts.size){moved=true;mode='pan';return}
   if(mode==='lasso'&&this.lasso){
    const path=new Path2D();for(const [x,y]of this.lasso)path.lineTo(x,y);path.closePath()
    const c=this.ctx;c.save();c.resetTransform()
    const found=this.visible.filter(f=>f.id&&c.isPointInPath(path,...f.center))
    c.restore();this.lasso=null;this.oncircle?.(found)
   }else if(!moved)this.ontap?.(this.hit(at(e)),this.world(at(e)))
   this.schedule()
  }
  el.onpointercancel=e=>{pts.delete(e.pointerId);this.lasso=null;mode='';this.schedule()}
  el.addEventListener('wheel',e=>{e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-250,250)*.0026),at(e))},{passive:false})
  el.ondblclick=e=>{if(!this.pin&&!this.drawMode)this.zoom(1.45,at(e))}
 }
 paint(){
  const {W,H,dpr,z,ctx:c}=this
  const {building,road}=this.palette,colors=building.colors,roadColors=road.colors
  this.x=clamp(this.x,-4290,3330);this.y=clamp(this.y,-5860,3100)
  const [l,t]=this.world([-35,-35]),[r,b]=this.world([W+35,H+35])
  this.visible=this.all.filter(f=>f.x1<=r&&f.y1<=b&&f.x2>=l&&f.y2>=t)
  const groups={}
  this.visible.forEach(f=>(groups[f.k]??=[]).push(f))
  const roads=groups.r||[],buildings=groups.b||[]
  const [noise,wave,leaves,lines]=this.paper
  c.setTransform(dpr,0,0,dpr,0,0)
  c.fillStyle='#edece5';c.fillRect(0,0,W,H)
  c.save()
  c.translate(W/2-this.x*z,H/2-this.y*z);c.scale(z,z)
  function fill(f,color){c.fillStyle=color;c.fill(f.path,'evenodd')}
  function stroke(f,color,width,dash=[]){c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;c.stroke(f.path)}
  const mat=(size)=>new DOMMatrix().translate(0,0).scale(size/z)
  wave.setTransform(mat(clamp(z*.38,.82,1.5)))
  leaves.setTransform(mat(clamp(z*.39,.68,2.3)))
  lines.setTransform(mat(1))
  c.lineJoin='round';c.lineCap='round'
  for(const f of groups.land||[]){
   fill(f,({parking:'#d9d8d1',school:'#dcdcd2',wetland:'#cccfc2',sand:'#dfdcd0',platform:'#fcfcf7'})[f.kind]||'#e2e0d8')
   if(z>.42){stroke(f,'#b5b4ac',.72/z);if(f.kind==='parking')fill(f,lines)}
  }
  for(const f of groups.park||[]){
   const isTurf=['pitch','playground','grass','meadow','golf_course'].includes(f.kind)
   fill(f,isTurf?'#d1d2c6':leaves)
   if(z>.37)stroke(f,'#919783',.66/z)
  }
  for(const f of [...(groups.sea||[]),...(groups.water||[])]){
   fill(f,wave);stroke(f,'#faf9f1',4.3/z);stroke(f,'#898f89',1.25/z)
  }
  for(const f of groups.stream||[])stroke(f,'#9fa6a3',Math.max(1/z,1))
  if(z>.55)for(const f of groups.trail||[]){
   const service=f.kind==='service'
   stroke(f,service?'#bdbdb4':'#989a90',service?3.45:1.65)
   stroke(f,service?'#f6f5ef':'#fffffa',service?2.8:1.2,service?[]:[1.9,.8])
  }
  const street=(arr)=>{
   const sz=f=>z<.32?(f.acc<=3?3.1:f.acc===4?1.86:1.05)/z:Math.max(1.5/z,f.w)
   for(const f of arr){
    if(z>.5)stroke(f,'#d2d1c8',sz(f)+3.5)
    stroke(f,z<.4?'#81847e':'#989993',sz(f)+(z<.4?(f.acc<=4?1.1:.38)/z:Math.min(2/z,1.25)))
   }
   for(const f of arr){
    const s=this.status(f)
    stroke(f,roadColors[s],sz(f))
   }
   if(z>.65)for(const f of arr){
    if(f.w>4)stroke(f,'#ffffffb0',Math.min(.8/z,.24),[2.5,3.2])
    if(f.acc<=4)stroke(f,'#787a734d',Math.min(.65/z,.17),[3,3])
   }
  }
  street(roads.filter(f=>Math.max(...f.z)<1))
  for(const f of groups.rail||[]){
   const w=Math.max(2/z,2.2)
   stroke(f,'#c4c3bb',w+1.8)
   if(z>.45){c.lineCap='butt';stroke(f,'#878682',w+.83,[.25,1.4]);c.lineCap='round'}
   stroke(f,'#646760',w)
   stroke(f,'#fbfaf2',w*.57,[Math.max(3.5/z,3),Math.max(2.7/z,2)])
  }
  street(roads.filter(f=>Math.max(...f.z)>=1))
  const detail=z>.95
  const shadow=Math.min(1.48,6/z)
  if(z>.18){c.save();c.translate(shadow,shadow*1.32);for(const f of buildings)fill(f,'#474a4535');c.restore()}
  for(const f of buildings){
   const state=this.status(f),s=f.hash%5,col=['#b1b0a9','#bdbcba','#b9b8b0','#a6a6a0','#c4c3bc'][s]
   if(z<.17&&f.area*z*z<1.05)continue
   const base=[177,188,183,169,193][s]
   const bright=Math.round(base/.87)
   fill(f,state===0?col:state===2?'rgb('+bright+','+(bright-1)+','+(bright-6)+')':colors[state])
   if(z<.18)continue
   if(detail&&f.area*z*z>210){
    c.save();c.clip(f.path,'evenodd')
    c.translate(...f.center);c.rotate(f.a)
    const span=Math.max(f.x2-f.x1,f.y2-f.y1)*1.5
    c.fillStyle='#fffef62a';c.fillRect(-span,-span,2*span,span)
    c.fillStyle='#28292313';c.fillRect(-span,0,2*span,span)
    c.fillStyle='#38363238';c.fillRect(-span,-.5/z,span*2,.85/z)
    c.fillStyle='#fffdf785';c.fillRect(-span,-1.28/z,span*2,.65/z)
    if(z>1.5){
     c.fillStyle='#34343117'
     for(let i=-span;i<span;i+=1.28)c.fillRect(i,0,.55/z,span)
     if(f.area>550){c.fillStyle='#fffef525';c.fillRect(0,-span,span,2*span)}
    }
    c.restore()
    stroke(f,'#fffefa9a',Math.min(1.7,3.4/z))
   }
   stroke(f,state%2?building.edge:'#696c65',clamp(z*.36,.52,1.45)/z)
  }
  if(z>.48)for(const f of groups.tree||[]){
   const [x,y]=f.center,a=1.65+.19*(f.hash%7)
   c.fillStyle='#565b512b';c.beginPath();c.arc(x+.65,y+.6,a,0,6.3);c.fill()
   c.beginPath();for(let j=0;j<32;j++){const l=j*Math.PI/16,h=a*(.93+.08*Math.sin(l*7+f.hash));c.lineTo(x+h*Math.cos(l),y+h*Math.sin(l))}
   c.closePath();c.fillStyle='#bfc2b6';c.fill();c.strokeStyle='#7b8175';c.lineWidth=.8/z;c.stroke()
   c.beginPath();c.arc(x-.13*a,y-.17*a,a*.57,3.2,5.1);c.strokeStyle='#f9f9f3bb';c.stroke()
  }
  for(const f of groups.p||[]){fill(f,colors[this.status(f)]);stroke(f,'#63645e',1.2/z)}
  if(z>1.65)for(const f of groups.entry||[]){
   const [x,y]=f.center;c.fillStyle='#fcfaf3';c.strokeStyle='#3d4b43';c.lineWidth=1.1/z
   c.beginPath();c.arc(x,y,3.1/z,0,6.29);c.fill();c.stroke()
  }
  const chosen=new Set([...this.marked,this.selected])
  for(const f of this.visible){
   if(!f.id)continue
   const select=chosen.has(f.id),state=this.status(f)
   const w=f.w||0,covered=state%2===1,shade=(w?roadColors:colors)[state]
   const outline=covered?(w?road.edge:building.edge):'#006957'
   if(this.filter!=='all'&&!this.match(f)&&!select){if(w)stroke(f,'#faf9f1a3',w);else fill(f,'#faf9f1b5')}
   if(select||(this.filter!=='all'&&this.match(f)&&z>.35)){
    stroke(f,'#ffffff',w+(select?6:2.6)/z)
    stroke(f,select||covered?outline:'#567e73',w+(select?3.6:1.3)/z)
    if(!w&&!select)fill(f,'#f9fff41c')
    if(w)stroke(f,shade,w)
   }
   if(!this.match(f)&&!select)continue
   if((state&&z<.6)||this.need.has(f.id)||select&&z<.8){
    c.beginPath();c.arc(...f.center,(select?6:4.5)/z,0,Math.PI*2)
    c.fillStyle=covered?shade:select?'#006957':this.need.has(f.id)?'#a55124':shade;c.fill()
    c.lineWidth=(select?2.2:1.6)/z;c.strokeStyle=this.need.has(f.id)?'#a55124':covered?outline:'#344640';c.stroke()
   }
  }
  if(this.lasso){
   c.beginPath();for(const v of this.lasso)c.lineTo(...v)
   c.fillStyle='#09775f21';c.fill();c.lineWidth=2/z;c.strokeStyle='#006659';c.stroke()
  }
  c.restore()
  if(z<.35){
   // Feather the import rectangle into the uncharted paper margin.
   const [x0,y0,x1,y1]=this.extent,[a,u]=this.screen(project([x0,y1])),[d,v]=this.screen(project([x1,y0]))
   const fade=(x,y,k,l)=>{const g=c.createLinearGradient(x,y,k,l);g.addColorStop(0,'#edece5');g.addColorStop(1,'#edece500');c.fillStyle=g;c.fillRect(0,0,W,H)}
   fade(a+3,0,a+Math.min(145,z*1550),0);fade(d-4,0,d-Math.min(131,z*1200),0)
   fade(0,u+2,0,u+Math.min(47,z*480));fade(0,v-2,0,v-Math.min(70,z*650))
  }
  c.fillStyle=noise;c.fillRect(0,0,W,H)
  this.labels(groups)
  if(this.pin){
   const [x,y]=this.screen(this.pin)
   c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.fillStyle='#a74220';c.fill()
   c.lineWidth=3;c.strokeStyle='white';c.stroke()
   c.beginPath();c.arc(x,y,3.2,0,6.29);c.fillStyle='white';c.fill()
   if(Number.isFinite(this.heading)){
    c.save();c.translate(x,y);c.rotate(this.heading*Math.PI/180);c.fillStyle='#a74220'
    c.beginPath();c.moveTo(-6,-16);c.lineTo(6,-16);c.lineTo(0,-27);c.fill();c.restore()
   }
  }
  const dist=[1,2,5,10,20,25,50,100,200,500,1000,2000,5000].filter(v=>v*z<(W<570?65:98)).at(-1)||1
  const scale=document.querySelector('#scale');scale.textContent=dist>=1000?dist/1000+' km':dist+' m';scale.style.width=Math.max(31,dist*z)+'px'
 }
 labels(groups){
  const {ctx:c,z,W,H}=this,boxes=[],seen=new Map()
  c.textBaseline='middle';c.textAlign='center';c.lineJoin='round'
  const write=(name,x,y,angle,font,col='#444844',room=1e5,style='')=>{
   if(!name||x<0||y<0||x>W||y>H)return
   if(seen.has(name)&&norm([x,y],seen.get(name))<390)return
   c.font=font
   const w=c.measureText(name).width+(style==='station'?36:0)
   if(w>room)return
   const a=Math.abs(Math.sin(angle)),d=Math.abs(Math.cos(angle)),rx=(w*d+16*a)/2+4,ry=(16*d+w*a)/2+3
   if(x-rx<-4||x+rx>W+4||boxes.some(([u,v,s,t])=>Math.abs(x-u)<s+rx&&Math.abs(y-v)<t+ry))return
   boxes.push([x,y,rx,ry]);seen.set(name,[x,y])
   c.save();c.translate(x,y);c.rotate(angle);c.lineWidth=3.5
   if(style==='station'){
    c.fillStyle='#34413e';c.beginPath();c.roundRect(-w/2,-14,w,28,8);c.fill()
    c.translate(-w/2+15,0);c.strokeStyle='white';c.lineWidth=1.4
    c.beginPath();c.roundRect(-6,-8,12,13,2);c.moveTo(-5,-1);c.lineTo(5,-1);c.moveTo(-3,5);c.lineTo(-6,8);c.moveTo(3,5);c.lineTo(6,8);c.stroke()
    c.fillStyle='white';c.fillRect(-4,1,2,1.6);c.fillRect(2,1,2,1.6);c.translate(w/2-6,0)
   }else{c.strokeStyle='#faf9f1ed';c.strokeText(name,0,0)}
   c.fillStyle=col;c.fillText(name,0,0);c.restore()
  }
  const poi=groups.poi||[]
  for(const f of poi)if(f.kind==='station'&&(z>.18||f.n==='Great Neck')){
   const [x,y]=this.screen(f.center)
   write(f.n,x,y,0,'bold 13px Georgia, serif','#fffdf6',1e5,'station')
  }
  if(z<.85)for(const f of poi.filter(v=>['town','village','hamlet','bay'].includes(v.kind)).sort((a,b)=>Number(b.kind==='town')-Number(a.kind==='town'))){
   const [x,y]=this.screen(f.center),town=f.kind==='town',bay=f.kind==='bay'
   if(z<.1&&!town&&!bay)continue
   write(f.n,x,y,bay?-.46:0,bay?'italic 15px Georgia,serif':(town?'bold 18px':'14px')+' Georgia,serif',bay?'#5d6765':'#343c38')
  }
  if(z>.11){
   const road=[...(groups.r||[])].sort((a,b)=>Number(b.n==='N Station Plaza')-Number(a.n==='N Station Plaza')||a.acc-b.acc||b.len-a.len)
   for(const f of road){
    if(f.acc>=5&&z<.75||f.acc===4&&z<.21||!f.n||f.len*z<30)continue
    const pts=f.lines[0],N=Math.ceil(f.len*z/48),cand=[]
    for(let i=0;i<pts.length-1;i++){
     const a=pts[i],b=pts[i+1],len=norm(a,b)*z
     if(len<.4)continue
     const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
     const n=Math.max(1,Math.ceil(len/82))
     for(let j=0;j<n;j++){
      const q=(j+.5)/n,[x,y]=this.screen([a[0]*(1-q)+b[0]*q,a[1]*(1-q)+b[1]*q])
      if(x>30&&x<W-30&&y>16&&y<H-16)cand.push({x,y,len,angle,rank:len/10-Math.hypot(x-W/2,y-H/2)*.12})
     }
    }
    for(const {x,y,angle,len}of cand.sort((a,b)=>b.rank-a.rank).slice(0,4)){
     const rot=angle>Math.PI/2?angle-Math.PI:angle< -Math.PI/2?angle+Math.PI:angle
     write(f.n,x,y,rot,(f.acc<=4?'600 ':'500 ')+clamp(10.6+Math.log2(z)*1.1,10.5,14.5)+'px Arial, sans-serif','#494c48',Math.max(len,Math.min(125,f.len*z*1.14)))
    }
   }
  }
  for(const f of poi){
   if(f.kind==='park'&&(z>.25||z>.064&&['Kings Point Park','Steppingstone Park','Allenwood Park','Great Neck Estates Park','Grace Avenue Park','Manor Park'].includes(f.n)))write(f.n,...this.screen(f.center),0,'italic 14px Georgia,serif','#495244')
   else if(z>1&&!['station','village','town','hamlet','bay','park'].includes(f.kind))write(f.n,...this.screen(f.center),0,'600 11.5px Arial,sans-serif','#484b45')
  }
  if(z>2.3)for(const f of groups.b||[]){
   const n=f.addr?.match(/^\d+[A-Za-z]?\b/)?.[0]
   if(!n||f.area*z*z<940)continue
   write(n,...this.screen(f.center),0,'600 11px Arial,sans-serif','#484842')
  }
 }
}
