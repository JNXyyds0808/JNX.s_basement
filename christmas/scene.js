import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {buildCourtyard,seatedPose,seatedDirection,seatedFov,seatedDrag} from './courtyard.js?v=1.1';
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js';
import {setupWall} from './wall.js?v=1.1';
const el=document.getElementById('scene'), status=document.getElementById('status');
const defaults={brightness:100,snow:60,ornaments:80,cloud:58,magic:40,speed:30,palette:'warm',orbit:true,paused:false};
const state={...defaults};
const ids=['brightness','snow','ornaments','cloud','magic','speed'];
let seed=49; function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296} const rr=(a,b)=>a+(b-a)*rand();
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});}catch(e){status.textContent='这台设备暂时无法启动实时3D，建议换一个支持 WebGL 的浏览器。';throw e;}
// Keep the same scene on software-rendered desktops, but avoid monopolizing the UI.
const gl=renderer.getContext(),debugRenderer=gl.getExtension('WEBGL_debug_renderer_info');
const softwareRenderer=debugRenderer?/swiftshader|llvmpipe|software/i.test(gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL)||''):false;
renderer.setPixelRatio(Math.min(devicePixelRatio,softwareRenderer?.65:innerWidth<701?.95:1.15));if(softwareRenderer)document.getElementById('quality').value='0.8';renderer.setSize(el.clientWidth,el.clientHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;el.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x081a2a);scene.fog=new THREE.FogExp2(0x142c3e,.045);
const cam=new THREE.PerspectiveCamera(42,el.clientWidth/el.clientHeight,.1,110);
const control=new OrbitControls(cam,renderer.domElement);control.enableDamping=true;control.dampingFactor=.055;control.enablePan=false;control.minDistance=5.9;control.maxDistance=17;control.minPolarAngle=.62;control.maxPolarAngle=1.57;control.target.set(0,2.70,0);
let skyView=false;
function homeCamera(){skyView=false;control.maxPolarAngle=1.57;let asp=el.clientWidth/el.clientHeight;let d=asp<.75?Math.min(16.5,Math.max(11.5,6.1/Math.max(.40,asp))):asp<1.25?11.6:11.25;cam.position.set(d*.66,4.25,d*.76);control.target.set(0,2.67,0);control.update();document.getElementById('skyView')?.setAttribute('aria-pressed','false')}homeCamera();
const hemi=new THREE.HemisphereLight(0xb3caff,0x394c62,.93);scene.add(hemi);
const key=new THREE.DirectionalLight(0xffdfb2,1.55);key.position.set(-5,7,4);scene.add(key);
const rim=new THREE.DirectionalLight(0xadc7ff,2.2);rim.position.set(5,5,-6);scene.add(rim);
const fill=new THREE.PointLight(0xffc46d,14,10,2);fill.position.set(0,3.1,3.8);scene.add(fill); const bounce=new THREE.PointLight(0xffbc70,9,6,2);bounce.position.set(-1.25,1.7,1.3);scene.add(bounce);const backWarm=new THREE.PointLight(0xffb76b,7,6,2);backWarm.position.set(.7,2.65,-1.3);scene.add(backWarm);
function radialTexture(){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.10,'rgba(255,255,255,.93)');g.addColorStop(.28,'rgba(255,255,255,.29)');g.addColorStop(.62,'rgba(255,255,255,.06)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}
const glowTex=radialTexture();
// Environment reflections, built from a procedural studio panorama rather than network assets.
const ec=document.createElement('canvas');ec.width=1024;ec.height=512;let ex=ec.getContext('2d');let gradient=ex.createLinearGradient(0,0,0,512);gradient.addColorStop(0,'#556d9d');gradient.addColorStop(.52,'#192b3d');gradient.addColorStop(1,'#373d45');ex.fillStyle=gradient;ex.fillRect(0,0,1024,512);
for(const [x,y,w,h] of [[160,90,170,120],[700,150,130,70],[450,52,38,150]]){ex.fillStyle='#fff2d2';ex.fillRect(x,y,w,h)}const env=new THREE.CanvasTexture(ec);env.mapping=THREE.EquirectangularReflectionMapping;env.colorSpace=THREE.SRGBColorSpace;
const pmrem=new THREE.PMREMGenerator(renderer);const envMap=pmrem.fromEquirectangular(env).texture;scene.environment=envMap;env.dispose();pmrem.dispose();
const tree=new THREE.Group();scene.add(tree);
const woodMat=new THREE.MeshStandardMaterial({color:0x3c251c,roughness:.94});
const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.062,.18,4.7,12),woodMat);trunk.position.y=2.35;tree.add(trunk);
// Continuous softly uneven snow field, with actual micro-normal texture.
const scn=document.createElement('canvas');scn.width=scn.height=256;let ctxS=scn.getContext('2d'),img=ctxS.createImageData(256,256);for(let i=0;i<256*256;i++){let v=168+Math.floor(rand()*66);img.data.set([v,v,v,255],i*4)}ctxS.putImageData(img,0,0);let snowTexture=new THREE.CanvasTexture(scn);snowTexture.wrapS=snowTexture.wrapT=THREE.RepeatWrapping;snowTexture.repeat.set(38,38);snowTexture.colorSpace=THREE.NoColorSpace;
const groundGeo=new THREE.PlaneGeometry(67,67,100,100);groundGeo.rotateX(-Math.PI/2);let gps=groundGeo.attributes.position;for(let i=0;i<gps.count;i++){let x=gps.getX(i),z=gps.getZ(i),r=Math.hypot(x,z);let ramp=Math.min(1,Math.max(0,(r-2.55)/3.4));let yy=ramp*(.095*Math.sin(x*.68+z*.28)+.065*Math.cos(z*.83-x*.39)+.035*Math.sin(x*1.3-z*.89))-.05;gps.setY(i,yy)}groundGeo.computeVertexNormals();const ground=new THREE.Mesh(groundGeo,new THREE.MeshStandardMaterial({color:0x8499b1,roughness:.97,bumpMap:snowTexture,bumpScale:.008}));scene.add(ground);
// Illustrated night sky, drawn on the world dome. The moon, stars and clouds stay in world space as the camera moves.
const skyUniforms={cloudAmount:{value:.58},skyTime:{value:0}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(75,40,24),new THREE.ShaderMaterial({uniforms:skyUniforms,side:THREE.BackSide,depthWrite:false,vertexShader:`varying vec3 vDir; void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vDir;
uniform float cloudAmount;uniform float skyTime;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return .54*noise(p)+.26*noise(p*2.03+3.)+.13*noise(p*4.13+7.)+.07*noise(p*8.1+11.);}
void main(){
 vec3 d=normalize(vDir);float h=d.y,angle=atan(d.z,d.x);
 vec3 zen=vec3(.012,.025,.071),mid=vec3(.032,.063,.13),hor=vec3(.09,.15,.24);
 vec3 col=mix(hor,mid,smoothstep(-.045,.18,h));col=mix(col,zen,smoothstep(.13,.68,h));
 vec3 m=normalize(vec3(-.58,.19,-1.));float dist=length(d-m);
 col+=vec3(.07,.115,.19)*exp(-dist*dist*18.);
 float disk=1.-smoothstep(.043,.046,dist);
 float marks=fbm(d.xz*160.+d.y*32.);vec3 moonCol=mix(vec3(.72,.79,.85),vec3(1.,.96,.82),smoothstep(.23,.8,marks));
 col=mix(col,moonCol,disk);col+=vec3(.26,.32,.38)*exp(-dist*dist*380.)*(1.-disk)*.42;
 // Broad painted cloud shapes, fine feathering, restrained moonlit rims.
 vec2 u=vec2(angle*3.9+skyTime*.009,h*12.);
 float shape=fbm(u+vec2(2.3,1.1))+.14*noise(u*vec2(.62,1.5));
 float band=smoothstep(.008,.10,h)*(1.-smoothstep(.48,.70,h));
 float threshold=mix(.78,.32,cloudAmount);
 float mask=smoothstep(threshold,threshold+.12,shape)*band*min(1.,cloudAmount*3.);
 float edge=smoothstep(threshold+.015,threshold+.085,shape)*(1.-smoothstep(threshold+.09,threshold+.22,shape));
 float secondary=fbm(u*vec2(.86,1.27)+vec2(20.,-2.));
 float light=.28+.72*exp(-dist*dist*3.4);
 vec3 cloud=mix(vec3(.035,.055,.106),vec3(.13,.19,.29),smoothstep(.36,.79,secondary));
 cloud+=vec3(.18,.23,.35)*edge*light;
 col=mix(col,cloud,mask*.86);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` }));sky.renderOrder=-1000;scene.add(sky);
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;let sh=shadowCanvas.getContext('2d');let sg=sh.createRadialGradient(64,64,5,64,64,64);sg.addColorStop(0,'rgba(10,21,34,.65)');sg.addColorStop(.45,'rgba(10,21,34,.32)');sg.addColorStop(1,'rgba(10,21,34,0)');sh.fillStyle=sg;sh.fillRect(0,0,128,128);
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(6.5,6.5),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=-.024;scene.add(shadow);
const lightPool=new THREE.Mesh(new THREE.PlaneGeometry(9,9),new THREE.MeshBasicMaterial({map:glowTex,color:0xeab775,transparent:true,opacity:.20,depthWrite:false,blending:THREE.AdditiveBlending}));lightPool.rotation.x=-Math.PI/2;lightPool.position.y=-.012;scene.add(lightPool);
// Forest silhouettes modelled as varied irregular branch-rings rather than stacked cones.
function remoteFir(h,width){let pos=[],idx=[],rings=24,segments=21;let offsets=Array.from({length:segments},()=>rr(.82,1.18));for(let k=0;k<rings;k++){let f=k/(rings-1);let base=width*Math.pow(1-f,.91);let y=h*(.16+.84*f);let scallop=k%3===0?1.07:k%3===1?.77:.92;for(let j=0;j<segments;j++){let a=j*6.283/segments,rad=Math.max(.012,base*scallop*offsets[j]*rr(.86,1.13));pos.push(Math.cos(a)*rad,y+(1-f)*rr(-.12,.12),Math.sin(a)*rad)}}for(let k=0;k<rings-1;k++)for(let j=0;j<segments;j++){let a=k*segments+j,b=k*segments+(j+1)%segments,c=a+segments,d=b+segments;idx.push(a,b,c,b,d,c)}let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g}
const firMats=[0x102d37,0x163844,0x22444d].map(t=>new THREE.MeshStandardMaterial({color:t,roughness:1,side:THREE.DoubleSide}));
for(let n=0;n<43;n++){let a=rr(0,6.283),r=rr(13,31),h=rr(3.2,8.2);let m=new THREE.Mesh(remoteFir(h,h*rr(.19,.26)),firMats[n%3]);m.position.set(Math.cos(a)*r,-.10,Math.sin(a)*r);m.rotation.y=rr(0,6.283);scene.add(m)}
// Starfield spans lower elevations so it is visible in the default composition.
const treeSeed=seed;
const stars=new Float32Array(570*3),starSize=new Float32Array(570),starAlpha=new Float32Array(570);
for(let i=0;i<570;i++){let a=rr(0,Math.PI*2),h=rr(.055,.91),r=60,rad=r*Math.sqrt(1-h*h);stars.set([Math.cos(a)*rad,h*r,Math.sin(a)*rad],i*3);starSize[i]=rr(1.3,3.3)*(i%29===0?1.6:1);starAlpha[i]=rr(.2,.85)}
let sgeo=new THREE.BufferGeometry();sgeo.setAttribute('position',new THREE.BufferAttribute(stars,3));sgeo.setAttribute('aSize',new THREE.BufferAttribute(starSize,1));sgeo.setAttribute('aAlpha',new THREE.BufferAttribute(starAlpha,1));
const starfield=new THREE.Points(sgeo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{cloudAmount:skyUniforms.cloudAmount,skyTime:skyUniforms.skyTime},vertexShader:`attribute float aSize;attribute float aAlpha;varying float vA;varying vec3 vD;void main(){vA=aAlpha;vD=normalize(position);gl_PointSize=aSize;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying float vA;varying vec3 vD;uniform float cloudAmount;uniform float skyTime;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return .54*noise(p)+.26*noise(p*2.03+3.)+.13*noise(p*4.13+7.)+.07*noise(p*8.1+11.);}
void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float h=vD.y;vec2 u=vec2(atan(vD.z,vD.x)*3.9+skyTime*.009,h*12.);float shape=fbm(u+vec2(2.3,1.1))+.14*noise(u*vec2(.62,1.5));float t=mix(.78,.32,cloudAmount);float mask=smoothstep(t,t+.12,shape)*smoothstep(.008,.10,h)*(1.-smoothstep(.48,.70,h))*min(1.,cloudAmount*3.);float m=length(vD-normalize(vec3(-.58,.19,-1.)));gl_FragColor=vec4(.74,.85,1.,exp(-r*r*4.)*vA*(1.-mask*.95)*smoothstep(.05,.085,m));}`}));scene.add(starfield);
seed=treeSeed;for(let i=0;i<380*3;i++)rand();
let H=5.25;const envelope=y=>2.08*Math.pow(Math.max(0,(H-y)/(H-.60)),.84);
const needles=[],colors=[],needleIndices=[],twigs=[],tipPoints=[];
const baseC=new THREE.Color(0x113426),midC=new THREE.Color(0x28533a),tipC=new THREE.Color(0x588359),snowC=new THREE.Color(0xacc4ba);
const c1=new THREE.Color(),c2=new THREE.Color(),c3=new THREE.Color();
function put(v,c){needles.push(v.x,v.y,v.z);colors.push(c.r,c.g,c.b)}
function needle(base,axis,len,snowy){
 let dir=axis.clone().normalize(), u=V().crossVectors(dir,V(0,1,0));if(u.lengthSq()<.00001)u.set(1,0,0);u.normalize();
 let vv=V().crossVectors(dir,u).normalize(),a=rr(0,Math.PI*2);
 let out=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(vv,Math.sin(a));let tip=base.clone().addScaledVector(dir,len*rr(.16,.63)).addScaledVector(out,len*rr(.65,1.03));
 let w=V().crossVectors(out,dir).normalize().multiplyScalar(rr(.009,.019)*.67);
 c1.copy(baseC).lerp(midC,rand()*.8); c2.copy(midC).lerp(tipC,rand()*.7);c3.copy(c2).lerp(snowC,snowy?rr(.25,.70):0);
 const l=base.clone().add(w),r=base.clone().sub(w);
 const ridge=base.clone().lerp(tip,.32).addScaledVector(out,.011);
 const i=needles.length/3;put(l,c1);put(r,c1);put(ridge,c2);put(tip,c3);needleIndices.push(i,i+1,i+2,i,i+2,i+3,i+1,i+3,i+2);
}
function twig(p,q,snowy,density=19){twigs.push(p.x,p.y,p.z,q.x,q.y,q.z);const ax=q.clone().sub(p),l=ax.length();for(let k=0;k<density;k++){let d=(k+rand())/density, pos=p.clone().lerp(q,d);needle(pos,ax,rr(.10,.19)*(1-d*.45),snowy&&rand()<.22)}}
for(let level=0;level<26;level++){
 let y=.58+level*(4.55/25),rad=envelope(y),n=Math.max(4,Math.floor(7+rad*3)),offset=rr(0,Math.PI*2);
 for(let j=0;j<n;j++){
  let a=offset+j*2*Math.PI/n+rr(-.17,.17),r=rad*rr(.78,1.08),dir=V(Math.cos(a),0,Math.sin(a)),side=V(-Math.sin(a),0,Math.cos(a));
  let root=V(0,y+rr(-.07,.07),0),tip=root.clone().addScaledVector(dir,r);tip.y+=rr(-.15,.15)-.08*(1-y/H);twig(root,tip,false,Math.ceil(15+rad*12));
  let snowy=rand()<.22;const ndiv=Math.max(5,Math.ceil(8*rad/1.5));
  for(let k=1;k<=ndiv;k++){
   let f=k/(ndiv+1),p=root.clone().lerp(tip,f),length=rad*(1-f)*rr(.22,.48)+.06;
   for(let sign of [-1,1]){
    let q=p.clone().addScaledVector(dir,length*rr(.45,.85)).addScaledVector(side,length*sign*rr(.55,.9));q.y+=rr(-.04,.16);
    twig(p,q,snowy,Math.ceil(10+length*27));
    // short three-dimensional sprays along each side twig
    for(let t=0;t<2;t++){let u=p.clone().lerp(q,(t+1)/3),v=u.clone().addScaledVector(dir,rr(.11,.23)*(1-t*.12)).addScaledVector(side,sign*rr(.03,.12));v.y+=rr(-.03,.10);twig(u,v,snowy,9)}
   }
  }
  // a dense spray at each branch tip
  for(let k=0;k<4;k++){let q=tip.clone().addScaledVector(dir,rr(.08,.19)).addScaledVector(side,rr(-.14,.14));q.y+=rr(-.03,.13);twig(tip.clone().addScaledVector(dir,-.19),q,snowy,14)}
  tipPoints.push({p:tip.clone(),a,dir});
 }
}
const needleGeom=new THREE.BufferGeometry();needleGeom.setAttribute('position',new THREE.Float32BufferAttribute(needles,3));needleGeom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));needleGeom.setIndex(needleIndices);needleGeom.computeVertexNormals();tree.add(new THREE.Mesh(needleGeom,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:0,side:THREE.DoubleSide})));
needles.length=0;colors.length=0;needleIndices.length=0;
let tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.Float32BufferAttribute(twigs,3));tree.add(new THREE.LineSegments(tg,new THREE.LineBasicMaterial({color:0x33412d,transparent:true,opacity:.60})));
const frostMat=new THREE.MeshStandardMaterial({color:0xd2e2e7,roughness:.97});
const frostGeo=new THREE.IcosahedronGeometry(1,1),frostPts=tipPoints.filter((t,i)=>i%9===0&&t.p.y>.8&&t.p.y<4.9);
const frostMesh=new THREE.InstancedMesh(frostGeo,frostMat,frostPts.length*3),frostDummy=new THREE.Object3D();let frostIndex=0;
for(const [i,t] of frostPts.entries())for(let j=0;j<3;j++){let size=.07+.02*Math.sin(i*2.1+j);frostDummy.position.copy(t.p).addScaledVector(t.dir,-.10-j*.08);frostDummy.position.y+=.048+.014*Math.sin(i+j);frostDummy.scale.set(size*1.65,size*.38,size*1.2);frostDummy.rotation.y=t.a;frostDummy.updateMatrix();frostMesh.setMatrixAt(frostIndex++,frostDummy.matrix)}frostMesh.instanceMatrix.needsUpdate=true;tree.add(frostMesh);

const colorsOrn=[0xa01820,0xd5a642,0x992c36,0xe3b973,0xc7d1c9];
const mats=colorsOrn.map((c,i)=>new THREE.MeshStandardMaterial({color:c,metalness:i===4?.68:.5,roughness:i===1?.23:.19,envMapIntensity:1.5}));
const caps=new THREE.MeshStandardMaterial({color:0xb89855,roughness:.3,metalness:.65});
const ballGeo=new THREE.SphereGeometry(1,20,14),capGeo=new THREE.CylinderGeometry(.45,.5,.4,8);
// Batch identical ornament materials into nine draw calls. Positions and seed remain V0.2-compatible.
const ornaments=[],buckets=[...mats.map(m=>({geo:ballGeo,mat:m,items:[]})),{geo:capGeo,mat:caps,items:[]},{geo:new THREE.TorusGeometry(.88,.045,6,28),mat:caps,items:[]},{geo:new THREE.TorusGeometry(.98,.035,6,24),mat:caps,items:[]}];
const candidates=tipPoints.filter(t=>t.p.y>.75&&t.p.y<4.8&&t.p.length()>0);
const ornDummy=new THREE.Object3D();
function ornEntry(bucket,index,p,scale,rotX=0,rotZ=0){ornDummy.position.copy(p);ornDummy.scale.setScalar(scale);ornDummy.rotation.set(rotX,0,rotZ);ornDummy.updateMatrix();buckets[bucket].items.push({index,matrix:ornDummy.matrix.clone()})}
for(let n=0;n<83;n++){let t=candidates[Math.floor(rand()*candidates.length)];if(!t)break;let b=rr(.075,.136),p=t.p.clone().addScaledVector(t.dir,rr(-.02,.05));p.y-=b*.78;ornEntry(n%mats.length,n,p,b);ornEntry(5,n,p.clone().add(V(0,b*1.05,0)),b);if(n%6===0)ornEntry(6,n,p.clone().add(V(0,b*.42,0)),b,Math.PI/2);if(n%5===0)ornEntry(7,n,p,b,Math.PI/2,rr(0,6.28));ornaments.push(p)}
for(const bucket of buckets){const inst=new THREE.InstancedMesh(bucket.geo,bucket.mat,bucket.items.length);bucket.items.forEach((o,i)=>inst.setMatrixAt(i,o.matrix));inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();bucket.mesh=inst;tree.add(inst)}
function ornamentDensity(f){let count=Math.ceil(ornaments.length*f);for(const bucket of buckets)bucket.mesh.count=bucket.items.filter(o=>o.index<count).length}
// A solid, faceted, double-sided ornament. Its transform is fixed to the tree, never the camera.
const topper=new THREE.Group();topper.position.set(0,H+.20,0);topper.rotation.y=.55;tree.add(topper);
function starGeometry(){const points=[];for(let i=0;i<10;i++){let a=Math.PI/2+i*Math.PI/5,r=i%2?.18:.40;points.push(V(Math.cos(a)*r,Math.sin(a)*r,0))}
const pos=[];const push=(a,b,c)=>pos.push(...a.toArray(),...b.toArray(),...c.toArray());for(let i=0;i<10;i++){let a=points[i],b=points[(i+1)%10];push(V(0,0,.135),a,b);push(V(0,0,-.135),b,a)}
const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.computeVertexNormals();return geo}
const star=new THREE.Mesh(starGeometry(),new THREE.MeshStandardMaterial({color:0xf0c15a,emissive:0xff9618,emissiveIntensity:.46,metalness:.73,roughness:.21}));topper.add(star);
const mount=new THREE.Mesh(new THREE.CylinderGeometry(.035,.073,.42,10),caps);mount.position.y=-.29;topper.add(mount);
const starGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffd386,opacity:.55,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));starGlow.scale.set(1.55,1.55,1);topper.add(starGlow);
// Bulbs follow naturally staggered branches and a winding strand; single GPU draw call.
const lightPositions=[],phase=[],lightSeed=[];let lightN=430; for(let i=0;i<lightN;i++){let t=tipPoints[Math.floor(i*tipPoints.length/lightN)%tipPoints.length];let a=t.a;let p=t.p.clone().addScaledVector(t.dir,rr(.055,.145));p.y+=rr(-.055,.07);lightPositions.push(p.x,p.y,p.z);phase.push(rr(0,6.283));lightSeed.push(rand())}
function makePointGeom(pos,ph,se){let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('aPhase',new THREE.Float32BufferAttribute(ph,1));g.setAttribute('aSeed',new THREE.Float32BufferAttribute(se,1));return g}
const uniforms={time:{value:0},bright:{value:1},pixel:{value:renderer.getPixelRatio()},palette:{value:0},density:{value:1},kind:{value:0}};
const shader=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`
 attribute float aPhase; attribute float aSeed; uniform float time; uniform float bright; uniform float pixel; uniform float density; uniform float kind; varying float vGlow; varying float vSeed;
 void main(){vSeed=aSeed;vec4 mv=modelViewMatrix*vec4(position,1.0);float pulse=.7+.3*sin(time*1.6+aPhase);vGlow=bright*pulse*step(aSeed,density);gl_PointSize=clamp((kind<.5?191.0:75.0)/max(1.0,-mv.z)*pixel,2.2,40.0);gl_Position=projectionMatrix*mv;}`,fragmentShader:`
 uniform float palette; uniform float kind; varying float vGlow; varying float vSeed;
 void main(){float r=length(gl_PointCoord-.5)*2.0;if(r>1.0)discard;vec3 c=vec3(1.,.62,.15);if(palette>.5&&palette<1.5)c=vec3(.36,.72,1.);if(palette>1.5){if(vSeed<.28)c=vec3(1.,.18,.10);else if(vSeed<.55)c=vec3(.20,.88,.51);else if(vSeed<.76)c=vec3(.32,.64,1.);};float a=exp(-r*r*5.)*.46+exp(-r*r*25.)*1.35;vec3 base=mix(c,vec3(1.,.89,.54),exp(-r*r*45.)); gl_FragColor=vec4(base,a*vGlow);}`});
const lightPoints=new THREE.Points(makePointGeom(lightPositions,phase,lightSeed),shader);tree.add(lightPoints);
const bulbGeo=new THREE.SphereGeometry(.025,6,5);const bulbMat=new THREE.MeshBasicMaterial({color:0xffd790});const bulbMesh=new THREE.InstancedMesh(bulbGeo,bulbMat,lightN);const dummy=new THREE.Object3D();for(let i=0;i<lightN;i++){dummy.position.fromArray(lightPositions,3*i);dummy.updateMatrix();bulbMesh.setMatrixAt(i,dummy.matrix)}tree.add(bulbMesh);
const magicPos=[],magicPhase=[],magicSeed=[];for(let i=0;i<130;i++){let a=rr(0,6.283),r=rr(1.3,3.2),y=rr(.2,5.9);magicPos.push(Math.cos(a)*r,y,Math.sin(a)*r);magicPhase.push(rr(0,6.283));magicSeed.push(rand())}const magicMat=shader.clone();magicMat.uniforms.kind.value=1;magicMat.uniforms.bright.value=.36;const spark=new THREE.Points(makePointGeom(magicPos,magicPhase,magicSeed),magicMat);scene.add(spark);
// Gift boxes with real dimensional ribbons and small bows.
const giftColors=[0x952b31,0x284e46,0x8c6f44,0x264155,0xba3c31];function paper(c,i){let cv=document.createElement('canvas');cv.width=cv.height=128;let cx=cv.getContext('2d');cx.fillStyle='#'+c.toString(16).padStart(6,'0');cx.fillRect(0,0,128,128);cx.fillStyle='rgba(240,222,173,.25)';if(i%2){for(let y=9;y<128;y+=18)for(let x=9;x<128;x+=18){cx.beginPath();cx.arc(x,y,1.5,0,6.28);cx.fill()}}else{cx.strokeStyle='rgba(255,224,160,.19)';cx.lineWidth=1;for(let x=-128;x<128;x+=17){cx.beginPath();cx.moveTo(x,0);cx.lineTo(x+128,128);cx.stroke()}}let tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;return tx}
const giftPositions=[[-1.55,.9],[-.8,1.92],[.05,2.15],[1.15,1.75],[1.82,.65],[.9,-1.62],[-1.4,-1.4]];
let goldMat=new THREE.MeshStandardMaterial({color:0xd7b770,metalness:.55,roughness:.38});
for(let i=0;i<giftPositions.length;i++){
 let [x,z]=giftPositions[i],g=new THREE.Group(),w=rr(.38,.62),h=rr(.24,.49),d=rr(.36,.59);let body=new THREE.Mesh(new RoundedBoxGeometry(w,h,d,2,.024),new THREE.MeshStandardMaterial({map:paper(giftColors[i%giftColors.length],i),roughness:.58}));body.position.y=h/2;g.add(body);
 let lid=new THREE.Mesh(new RoundedBoxGeometry(w+.018,.045,d+.018,2,.009),body.material);lid.position.y=h;g.add(lid);
 let rw=.067;[[rw,h+.05,d+.025],[w+.025,h+.05,rw]].forEach(sz=>{let band=new THREE.Mesh(new THREE.BoxGeometry(...sz),goldMat);band.position.y=h/2;g.add(band)});
 for(let sig of [-1,1]){let bow=new THREE.Mesh(new THREE.TorusGeometry(.085,.018,8,18),goldMat);bow.position.set(sig*.07,h+.065,0);bow.rotation.set(.7,0,sig*.22);bow.scale.set(1,.64,.75);g.add(bow)}
 g.position.set(x,0,z);g.rotation.y=rr(-.9,.9);scene.add(g);let gs=shadow.clone();gs.scale.set(.19,.19,1);gs.position.set(x,-.018,z);scene.add(gs)
}
// The winter courtyard is independent of the hero tree model.
const courtyard=buildCourtyard({scene,glowTex,shadow});
const benchDialog=document.getElementById('benchDialog'),wallDialog=document.getElementById('wallDialog');
const wallUI=setupWall(wallDialog,n=>courtyard.setMessageCount(n));
let seated=false,yaw=0,pitch=0,storedView=null,drag=null,modalOrbit=null;
function openSceneDialog(d){if(d.open)return;modalOrbit=state.orbit;state.orbit=false;apply();if(d===wallDialog)wallUI.refresh();d.showModal()}
for(const d of [benchDialog,wallDialog]){d.addEventListener('close',()=>{if(!seated&&modalOrbit!==null){state.orbit=modalOrbit;apply()}modalOrbit=null});d.addEventListener('click',e=>{if(e.target===d){let r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})}
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.close).close()));
document.getElementById('benchAction').onclick=()=>openSceneDialog(benchDialog);
document.getElementById('wallAction').onclick=()=>openSceneDialog(wallDialog);
function sit(){if(seated)return;storedView={pos:cam.position.clone(),target:control.target.clone(),orbit:modalOrbit??state.orbit,sky:skyView,polar:control.maxPolarAngle,fov:cam.fov};seated=true;benchDialog.close();control.enabled=false;control.autoRotate=false;state.orbit=false;const pose=seatedPose();cam.position.copy(pose.eye);cam.fov=seatedFov(cam.aspect);cam.updateProjectionMatrix();yaw=pose.yaw;pitch=pose.pitch;cam.lookAt(cam.position.clone().add(seatedDirection(yaw,pitch)));document.body.classList.add('seated');document.getElementById('seatGuide').hidden=false;document.getElementById('leaveSeat').hidden=false;panel.hidden=true;panelLabel();apply()}
function leaveSeat(){if(!seated)return;seated=false;control.enabled=true;document.body.classList.remove('seated');document.getElementById('seatGuide').hidden=true;document.getElementById('leaveSeat').hidden=true;cam.position.copy(storedView.pos);cam.fov=storedView.fov;cam.updateProjectionMatrix();control.target.copy(storedView.target);control.maxPolarAngle=storedView.polar;skyView=storedView.sky;state.orbit=storedView.orbit;control.update();apply();storedView=null}
document.getElementById('sitDown').onclick=sit;document.getElementById('leaveSeat').onclick=leaveSeat;
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
const canvas=renderer.domElement;let down=null;
canvas.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;down={x:e.clientX,y:e.clientY};if(seated){drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)}});
canvas.addEventListener('pointermove',e=>{if(!seated||!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;const next=seatedDrag(yaw,pitch,dx,dy);yaw=next.yaw;pitch=next.pitch;cam.lookAt(cam.position.clone().add(seatedDirection(yaw,pitch)))});
canvas.addEventListener('pointerup',e=>{if(!e.isPrimary)return;const wasDown=down;down=null;if(drag&&drag.id===e.pointerId){drag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)}if(seated||!wasDown||Math.hypot(e.clientX-wasDown.x,e.clientY-wasDown.y)>7)return;const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,cam);let hit=ray.intersectObjects(courtyard.targets,false)[0];if(hit?.object.userData.action==='bench')openSceneDialog(benchDialog);if(hit?.object.userData.action==='wall')openSceneDialog(wallDialog)});
canvas.addEventListener('pointercancel',()=>{drag=null;down=null});
window.addEventListener('keydown',e=>{if(!seated||wallDialog.open||benchDialog.open)return;if(e.key==='Escape'){leaveSeat();return}const directions={ArrowLeft:[.09,0],ArrowRight:[-.09,0],ArrowUp:[0,.075],ArrowDown:[0,-.075]};if(!directions[e.key])return;e.preventDefault();const [a,b]=directions[e.key];yaw+=a;pitch=THREE.MathUtils.clamp(pitch+b,-.83,1.48);cam.lookAt(cam.position.clone().add(seatedDirection(yaw,pitch)))});
// Falling snow in a bounded volume around the camera.
const count=1700;const sp=new Float32Array(count*3),vel=new Float32Array(count),srandom=new Float32Array(count);
for(let i=0;i<count;i++){sp.set([rr(-11,11),rr(.1,13),rr(-11,11)],3*i);vel[i]=rr(.52,1.5);srandom[i]=rand()}
const snowGeom=new THREE.BufferGeometry();snowGeom.setAttribute('position',new THREE.BufferAttribute(sp,3));snowGeom.setAttribute('shade',new THREE.BufferAttribute(srandom,1));
const snowMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixel:{value:renderer.getPixelRatio()},amount:{value:.6}},vertexShader:`attribute float shade;uniform float pixel;uniform float amount;varying float vAlpha;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vAlpha=(.32+.58*shade)*step(shade,amount);gl_PointSize=clamp((25.+42.*shade)/max(1.,-mv.z)*pixel,1.0,12.0);gl_Position=projectionMatrix*mv;}`,fragmentShader:`varying float vAlpha;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=smoothstep(1.,.22,r)*vAlpha;gl_FragColor=vec4(.89,.95,1.,a);}`});const snow=new THREE.Points(snowGeom,snowMat);scene.add(snow);
function apply(){shader.uniforms.bright.value=state.brightness/100;shader.uniforms.palette.value={warm:0,ice:1,festive:2}[state.palette];shader.uniforms.pixel.value=renderer.getPixelRatio();let chosen=new THREE.Color(state.palette==='ice'?0x80caff:state.palette==='festive'?0xffb042:0xffd386);
bulbMat.color.copy(chosen).multiplyScalar(Math.min(1,state.brightness/80));bulbMesh.visible=state.brightness>0;starGlow.material.color.copy(chosen);starGlow.material.opacity=.45*state.brightness/100;star.material.emissive.copy(chosen);star.material.emissiveIntensity=state.brightness/175;fill.intensity=20*state.brightness/100;bounce.intensity=9*state.brightness/100;backWarm.intensity=7*state.brightness/100;fill.color.copy(chosen);bounce.color.copy(chosen);backWarm.color.copy(chosen);lightPool.material.color.copy(chosen);lightPool.material.opacity=.28*state.brightness/100;snowMat.uniforms.amount.value=state.snow/100;magicMat.uniforms.density.value=state.magic/100;magicMat.uniforms.bright.value=state.magic/100*.7;magicMat.uniforms.palette.value=shader.uniforms.palette.value;ornamentDensity(state.ornaments/100);skyUniforms.cloudAmount.value=state.cloud/100;control.autoRotate=!seated&&state.orbit&&!state.paused&&state.speed>0;control.autoRotateSpeed=state.speed*.035;for(const id of ids){document.getElementById(id+'Out').textContent=state[id]+'%'}document.getElementById('orbit').classList.toggle('sel',state.orbit);document.getElementById('orbit').setAttribute('aria-pressed',state.orbit);document.getElementById('pause').classList.toggle('sel',state.paused);document.getElementById('pause').setAttribute('aria-pressed',state.paused);document.getElementById('pause').textContent=state.paused?'继续动画':'暂停动画';document.querySelectorAll('[data-palette]').forEach(b=>{b.classList.toggle('active',b.dataset.palette===state.palette);b.setAttribute('aria-pressed',b.dataset.palette===state.palette)})}
for(const id of ids){document.getElementById(id).addEventListener('input',e=>{state[id]=Number(e.target.value);apply()})}
document.querySelectorAll('[data-palette]').forEach(b=>b.addEventListener('click',()=>{state.palette=b.dataset.palette;apply()}));
document.getElementById('orbit').onclick=()=>{if(seated)leaveSeat();state.orbit=!state.orbit;apply()};
document.getElementById('pause').onclick=()=>{state.paused=!state.paused;apply()};
document.getElementById('skyView').onclick=()=>{if(seated){pitch=.95;cam.lookAt(cam.position.clone().add(seatedDirection(yaw,pitch)));return}if(skyView){homeCamera();apply();return}skyView=true;let dist=Math.max(9.5,Math.hypot(cam.position.x,cam.position.z));control.maxPolarAngle=2.08;control.target.set(0,6.3,0);cam.position.set(.50*dist,2.65,.866*dist);control.update();document.getElementById('skyView').setAttribute('aria-pressed','true');state.orbit=false;apply()};
document.getElementById('reset').onclick=()=>{if(seated)leaveSeat();Object.assign(state,defaults);for(const id of ids)document.getElementById(id).value=state[id];homeCamera();apply()};
document.getElementById('snapshot').onclick=()=>{renderer.render(scene,cam);renderer.domElement.toBlob(b=>{if(!b)return;let a=document.createElement('a');let u=URL.createObjectURL(b);a.href=u;a.download='snowy-christmas-tree.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},'image/png')};
let qualityManual=false;document.getElementById("quality").onchange=e=>{qualityManual=true;let q=Number(e.target.value);renderer.setPixelRatio(Math.min(devicePixelRatio,q));renderer.setSize(el.clientWidth,el.clientHeight);shader.uniforms.pixel.value=renderer.getPixelRatio();magicMat.uniforms.pixel.value=renderer.getPixelRatio();snowMat.uniforms.pixel.value=renderer.getPixelRatio()};
const panel=document.getElementById('panel'),toggle=document.getElementById('togglePanel'),beauty=document.getElementById('beauty');if(innerWidth<701)panel.hidden=true;
function panelLabel(){toggle.textContent=panel.hidden?'打开调试':'隐藏调试';toggle.setAttribute('aria-expanded',!panel.hidden)}
toggle.onclick=()=>{panel.hidden=!panel.hidden;panelLabel()};panelLabel();
beauty.onclick=()=>{let active=document.body.classList.toggle('immersive');beauty.setAttribute('aria-pressed',active);beauty.textContent=active?'退出欣赏':'沉浸欣赏';};
window.addEventListener('resize',()=>{const w=el.clientWidth,h=el.clientHeight;cam.aspect=w/h;if(seated)cam.fov=seatedFov(cam.aspect);cam.updateProjectionMatrix();renderer.setSize(w,h)});
apply();status.hidden=true;
let then=performance.now(),time=0,slowFrames=0;function frame(now){if(document.hidden||now-then<(softwareRenderer&&!qualityManual?110:31)){requestAnimationFrame(frame);return}const elapsed=now-then;if(!qualityManual&&elapsed>105){slowFrames++;if(slowFrames===10&&renderer.getPixelRatio()>.75){renderer.setPixelRatio(.75);renderer.setSize(el.clientWidth,el.clientHeight);for(const u of [shader.uniforms,magicMat.uniforms,snowMat.uniforms])u.pixel.value=renderer.getPixelRatio();document.getElementById('quality').value='0.8'}}else slowFrames=Math.max(0,slowFrames-1);let dt=Math.min(elapsed/1000,.055);then=now;if(!state.paused){time+=dt;shader.uniforms.time.value=time;magicMat.uniforms.time.value=time;spark.rotation.y=time*.065;skyUniforms.skyTime.value=time;courtyard.animate(time,dt);for(let i=0;i<count;i++){sp[3*i+1]-=vel[i]*dt;sp[3*i]+=.14*Math.sin(time*.45+srandom[i]*6)*dt;if(sp[3*i+1]<.03){sp[3*i+1]=12.5;sp[3*i]=rr(-11,11);sp[3*i+2]=rr(-11,11)}}snowGeom.attributes.position.needsUpdate=true;}if(!seated)control.update(dt);renderer.render(scene,cam);requestAnimationFrame(frame)}requestAnimationFrame(frame);
