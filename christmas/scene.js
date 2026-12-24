import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
const el=document.getElementById('scene'), status=document.getElementById('status');
const defaults={brightness:100,snow:60,ornaments:80,height:100,magic:40,speed:30,palette:'warm',orbit:true,paused:false};
const state={...defaults};
const ids=['brightness','snow','ornaments','height','magic','speed'];
let seed=49; function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296} const rr=(a,b)=>a+(b-a)*rand();
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});}catch(e){status.textContent='这台设备暂时无法启动实时3D，建议换一个支持 WebGL 的浏览器。';throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.15));renderer.setSize(el.clientWidth,el.clientHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;el.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x081a2a);scene.fog=new THREE.FogExp2(0x142c3e,.045);
const cam=new THREE.PerspectiveCamera(42,el.clientWidth/el.clientHeight,.1,110);
const control=new OrbitControls(cam,renderer.domElement);control.enableDamping=true;control.dampingFactor=.055;control.enablePan=false;control.minDistance=5.9;control.maxDistance=17;control.minPolarAngle=.62;control.maxPolarAngle=1.52;control.target.set(0,2.70,0);
function homeCamera(){let asp=el.clientWidth/el.clientHeight;let d=asp<.75?Math.min(16.5,Math.max(11.5,6.1/Math.max(.40,asp))):asp<1.25?10.7:9.9;cam.position.set(d*.66,3.85,d*.76);control.target.set(0,2.67,0);control.update()}homeCamera();
const hemi=new THREE.HemisphereLight(0x9bbcff,0x31404b,1.18);scene.add(hemi);
const key=new THREE.DirectionalLight(0xffdbba,1.7);key.position.set(-5,7,4);scene.add(key);
const rim=new THREE.DirectionalLight(0x8ebfff,1.85);rim.position.set(5,5,-6);scene.add(rim);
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
const groundGeo=new THREE.PlaneGeometry(67,67,100,100);groundGeo.rotateX(-Math.PI/2);let gps=groundGeo.attributes.position;for(let i=0;i<gps.count;i++){let x=gps.getX(i),z=gps.getZ(i),r=Math.hypot(x,z);let ramp=Math.min(1,Math.max(0,(r-2.55)/3.4));let yy=ramp*(.095*Math.sin(x*.68+z*.28)+.065*Math.cos(z*.83-x*.39)+.035*Math.sin(x*1.3-z*.89))-.05;gps.setY(i,yy)}groundGeo.computeVertexNormals();const ground=new THREE.Mesh(groundGeo,new THREE.MeshStandardMaterial({color:0x768faa,roughness:.94,bumpMap:snowTexture,bumpScale:.016}));scene.add(ground);
// Vertical sky gradient gives cinematic atmospheric separation instead of a flat blue background.
const sky=new THREE.Mesh(new THREE.SphereGeometry(75,40,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:`varying vec3 vDir; void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vDir;void main(){float h=normalize(vDir).y;vec3 zen=vec3(.002,.006,.016);vec3 hor=vec3(.025,.052,.09);vec3 c=mix(hor,zen,smoothstep(-.04,.55,h));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));sky.renderOrder=-1000;scene.add(sky);
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;let sh=shadowCanvas.getContext('2d');let sg=sh.createRadialGradient(64,64,5,64,64,64);sg.addColorStop(0,'rgba(10,21,34,.65)');sg.addColorStop(.45,'rgba(10,21,34,.32)');sg.addColorStop(1,'rgba(10,21,34,0)');sh.fillStyle=sg;sh.fillRect(0,0,128,128);
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(6.5,6.5),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=-.024;scene.add(shadow);
// Forest silhouettes modelled as varied irregular branch-rings rather than stacked cones.
function remoteFir(h,width){let pos=[],idx=[],rings=24,segments=21;let offsets=Array.from({length:segments},()=>rr(.82,1.18));for(let k=0;k<rings;k++){let f=k/(rings-1);let base=width*Math.pow(1-f,.91);let y=h*(.16+.84*f);let scallop=k%3===0?1.07:k%3===1?.77:.92;for(let j=0;j<segments;j++){let a=j*6.283/segments,rad=Math.max(.012,base*scallop*offsets[j]*rr(.86,1.13));pos.push(Math.cos(a)*rad,y+(1-f)*rr(-.12,.12),Math.sin(a)*rad)}}for(let k=0;k<rings-1;k++)for(let j=0;j<segments;j++){let a=k*segments+j,b=k*segments+(j+1)%segments,c=a+segments,d=b+segments;idx.push(a,b,c,b,d,c)}let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g}
const firMats=[0x102d37,0x163844,0x22444d].map(t=>new THREE.MeshStandardMaterial({color:t,roughness:1,side:THREE.DoubleSide}));
for(let n=0;n<43;n++){let a=rr(0,6.283),r=rr(13,31),h=rr(3.2,8.2);let m=new THREE.Mesh(remoteFir(h,h*rr(.19,.26)),firMats[n%3]);m.position.set(Math.cos(a)*r,-.10,Math.sin(a)*r);m.rotation.y=rr(0,6.283);scene.add(m)}
// Stars, distant haze and a moon visible as the camera turns.
const stars=new Float32Array(380*3);for(let i=0;i<380;i++){let a=rr(0,Math.PI*2),h=rr(12,42),r=rr(35,52);stars.set([Math.cos(a)*r,h,Math.sin(a)*r],i*3)}
let sgeo=new THREE.BufferGeometry();sgeo.setAttribute('position',new THREE.BufferAttribute(stars,3));scene.add(new THREE.Points(sgeo,new THREE.PointsMaterial({color:0xcbdfee,size:.12,map:glowTex,transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending,fog:false})));
const moon=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xbcd8ff,opacity:.48,transparent:true,fog:false,blending:THREE.AdditiveBlending}));moon.position.set(-27,24,-43);moon.scale.set(8,8,1);scene.add(moon);
let H=5.25;const envelope=y=>2.08*Math.pow(Math.max(0,(H-y)/(H-.60)),.84);
const needles=[],colors=[],twigs=[],tipPoints=[];
const baseC=new THREE.Color(0x113426),midC=new THREE.Color(0x28533a),tipC=new THREE.Color(0x588359),snowC=new THREE.Color(0xacc4ba);
const c1=new THREE.Color(),c2=new THREE.Color(),c3=new THREE.Color();
function put(v,c){needles.push(v.x,v.y,v.z);colors.push(c.r,c.g,c.b)}
function needle(base,axis,len,snowy){
 let dir=axis.clone().normalize(), u=V().crossVectors(dir,V(0,1,0));if(u.lengthSq()<.00001)u.set(1,0,0);u.normalize();
 let vv=V().crossVectors(dir,u).normalize(),a=rr(0,Math.PI*2);
 let out=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(vv,Math.sin(a));let tip=base.clone().addScaledVector(dir,len*rr(.16,.63)).addScaledVector(out,len*rr(.65,1.03));
 let w=V().crossVectors(out,dir).normalize().multiplyScalar(rr(.009,.019));
 c1.copy(baseC).lerp(midC,rand()*.8); c2.copy(midC).lerp(tipC,rand()*.7);c3.copy(c2).lerp(snowC,snowy?rr(.25,.70):0);
 put(base.clone().add(w),c1);put(base.clone().sub(w),c1);put(tip,c3)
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
const needleGeom=new THREE.BufferGeometry();needleGeom.setAttribute('position',new THREE.Float32BufferAttribute(needles,3));needleGeom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));needleGeom.computeVertexNormals();tree.add(new THREE.Mesh(needleGeom,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87,metalness:0,side:THREE.DoubleSide})));
let tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.Float32BufferAttribute(twigs,3));tree.add(new THREE.LineSegments(tg,new THREE.LineBasicMaterial({color:0x2c4930,transparent:true,opacity:.65})));
const colorsOrn=[0xa01820,0xd5a642,0x992c36,0xe3b973,0xc7d1c9];
const mats=colorsOrn.map((c,i)=>new THREE.MeshStandardMaterial({color:c,metalness:i===4?.68:.5,roughness:i===1?.23:.19,envMapIntensity:1.5}));
const caps=new THREE.MeshStandardMaterial({color:0xb89855,roughness:.3,metalness:.65});
const ballGeo=new THREE.SphereGeometry(1,20,14),capGeo=new THREE.CylinderGeometry(.45,.5,.4,8);
const ornaments=[];
let candidates=tipPoints.filter(t=>t.p.y>.75&&t.p.y<4.8&&t.p.length()>0);
for(let n=0;n<83;n++){let t=candidates[Math.floor(rand()*candidates.length)];if(!t)break;let g=new THREE.Group();let b=rr(.075,.136);g.position.copy(t.p).addScaledVector(t.dir,rr(-.02,.05));g.position.y-=b*.78;let ball=new THREE.Mesh(ballGeo,mats[n%mats.length]);ball.scale.setScalar(b);g.add(ball);let cap=new THREE.Mesh(capGeo,caps);cap.scale.setScalar(b);cap.position.y=b*1.05;g.add(cap);tree.add(g);if(n%6===0){let ring=new THREE.Mesh(new THREE.TorusGeometry(b*.88,b*.045,6,28),caps);ring.rotation.x=Math.PI/2;ring.position.y=b*.42;g.add(ring)}if(n%5===0){let ring=new THREE.Mesh(new THREE.TorusGeometry(b*.98,b*.035,6,24),caps);ring.rotation.set(Math.PI/2,0,rr(0,6.28));g.add(ring)}ornaments.push(g)}
function starShape(){let s=new THREE.Shape();for(let i=0;i<10;i++){let a=Math.PI/2+i*Math.PI/5,r=i%2?.175:.38,x=Math.cos(a)*r,y=Math.sin(a)*r;i?s.lineTo(x,y):s.moveTo(x,y)}s.closePath();return s}
const star=new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(),{depth:.085,bevelEnabled:true,bevelThickness:.037,bevelSize:.023,bevelSegments:3,steps:1}),new THREE.MeshStandardMaterial({color:0xe1ab39,emissive:0xff9618,emissiveIntensity:.46,metalness:.68,roughness:.24}));star.position.set(0,H+.22,0);tree.add(star);
const starGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffd386,opacity:.55,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));starGlow.position.set(0,H+.22,-.035);starGlow.scale.set(1.65,1.65,1);tree.add(starGlow);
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
 let [x,z]=giftPositions[i],g=new THREE.Group(),w=rr(.38,.62),h=rr(.24,.49),d=rr(.36,.59);let body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({map:paper(giftColors[i%giftColors.length],i),roughness:.58}));body.position.y=h/2;g.add(body);
 let lid=new THREE.Mesh(new THREE.BoxGeometry(w+.018,.045,d+.018),body.material);lid.position.y=h;g.add(lid);
 let rw=.067;[[rw,h+.05,d+.025],[w+.025,h+.05,rw]].forEach(sz=>{let band=new THREE.Mesh(new THREE.BoxGeometry(...sz),goldMat);band.position.y=h/2;g.add(band)});
 for(let sig of [-1,1]){let bow=new THREE.Mesh(new THREE.TorusGeometry(.085,.018,8,18),goldMat);bow.position.set(sig*.07,h+.065,0);bow.rotation.set(.7,0,sig*.22);bow.scale.set(1,.64,.75);g.add(bow)}
 g.position.set(x,0,z);g.rotation.y=rr(-.9,.9);scene.add(g);let gs=shadow.clone();gs.scale.set(.19,.19,1);gs.position.set(x,-.018,z);scene.add(gs)
}
// Falling snow in a bounded volume around the camera.
const count=1700;const sp=new Float32Array(count*3),vel=new Float32Array(count),srandom=new Float32Array(count);
for(let i=0;i<count;i++){sp.set([rr(-11,11),rr(.1,13),rr(-11,11)],3*i);vel[i]=rr(.52,1.5);srandom[i]=rand()}
const snowGeom=new THREE.BufferGeometry();snowGeom.setAttribute('position',new THREE.BufferAttribute(sp,3));snowGeom.setAttribute('shade',new THREE.BufferAttribute(srandom,1));
const snowMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixel:{value:renderer.getPixelRatio()},amount:{value:.6}},vertexShader:`attribute float shade;uniform float pixel;uniform float amount;varying float vAlpha;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vAlpha=(.32+.58*shade)*step(shade,amount);gl_PointSize=clamp((25.+42.*shade)/max(1.,-mv.z)*pixel,1.0,12.0);gl_Position=projectionMatrix*mv;}`,fragmentShader:`varying float vAlpha;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=smoothstep(1.,.22,r)*vAlpha;gl_FragColor=vec4(.89,.95,1.,a);}`});const snow=new THREE.Points(snowGeom,snowMat);scene.add(snow);
function apply(){shader.uniforms.bright.value=state.brightness/100;shader.uniforms.palette.value={warm:0,ice:1,festive:2}[state.palette];shader.uniforms.pixel.value=renderer.getPixelRatio();let chosen=new THREE.Color(state.palette==='ice'?0x80caff:state.palette==='festive'?0xffb042:0xffd386);
bulbMat.color.copy(chosen).multiplyScalar(Math.min(1,state.brightness/80));bulbMesh.visible=state.brightness>0;starGlow.material.color.copy(chosen);starGlow.material.opacity=.45*state.brightness/100;star.material.emissive.copy(chosen);star.material.emissiveIntensity=state.brightness/175;fill.intensity=20*state.brightness/100;bounce.intensity=9*state.brightness/100;backWarm.intensity=7*state.brightness/100;fill.color.copy(chosen);bounce.color.copy(chosen);backWarm.color.copy(chosen);snowMat.uniforms.amount.value=state.snow/100;magicMat.uniforms.density.value=state.magic/100;magicMat.uniforms.bright.value=state.magic/100*.7;magicMat.uniforms.palette.value=shader.uniforms.palette.value;for(let i=0;i<ornaments.length;i++)ornaments[i].visible=i<ornaments.length*(state.ornaments/100);tree.scale.y=state.height/100;control.target.y=2.67*state.height/100;control.autoRotate=state.orbit&&!state.paused&&state.speed>0;control.autoRotateSpeed=state.speed*.035;for(const id of ids){document.getElementById(id+'Out').textContent=state[id]+'%'}document.getElementById('orbit').classList.toggle('sel',state.orbit);document.getElementById('orbit').setAttribute('aria-pressed',state.orbit);document.getElementById('pause').classList.toggle('sel',state.paused);document.getElementById('pause').setAttribute('aria-pressed',state.paused);document.getElementById('pause').textContent=state.paused?'继续动画':'暂停动画';document.querySelectorAll('[data-palette]').forEach(b=>{b.classList.toggle('active',b.dataset.palette===state.palette);b.setAttribute('aria-pressed',b.dataset.palette===state.palette)})}
for(const id of ids){document.getElementById(id).addEventListener('input',e=>{state[id]=Number(e.target.value);apply()})}
document.querySelectorAll('[data-palette]').forEach(b=>b.addEventListener('click',()=>{state.palette=b.dataset.palette;apply()}));
document.getElementById('orbit').onclick=()=>{state.orbit=!state.orbit;apply()};
document.getElementById('pause').onclick=()=>{state.paused=!state.paused;apply()};
document.getElementById('reset').onclick=()=>{Object.assign(state,defaults);for(const id of ids)document.getElementById(id).value=state[id];homeCamera();apply()};
document.getElementById('snapshot').onclick=()=>{renderer.render(scene,cam);renderer.domElement.toBlob(b=>{if(!b)return;let a=document.createElement('a');let u=URL.createObjectURL(b);a.href=u;a.download='snowy-christmas-tree.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},'image/png')};
document.getElementById("quality").onchange=e=>{let q=Number(e.target.value);renderer.setPixelRatio(Math.min(devicePixelRatio,q));renderer.setSize(el.clientWidth,el.clientHeight);shader.uniforms.pixel.value=renderer.getPixelRatio();magicMat.uniforms.pixel.value=renderer.getPixelRatio();snowMat.uniforms.pixel.value=renderer.getPixelRatio()};
const panel=document.getElementById('panel'),toggle=document.getElementById('togglePanel'),beauty=document.getElementById('beauty');if(innerWidth<701)panel.hidden=true;
function panelLabel(){toggle.textContent=panel.hidden?'打开调试':'隐藏调试';toggle.setAttribute('aria-expanded',!panel.hidden)}
toggle.onclick=()=>{panel.hidden=!panel.hidden;panelLabel()};panelLabel();
beauty.onclick=()=>{let active=document.body.classList.toggle('immersive');beauty.setAttribute('aria-pressed',active);beauty.textContent=active?'退出欣赏':'沉浸欣赏';};
window.addEventListener('resize',()=>{const w=el.clientWidth,h=el.clientHeight;cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h)});
apply();status.hidden=true;
let then=performance.now(),time=0;function frame(now){if(now-then<31){requestAnimationFrame(frame);return}let dt=Math.min((now-then)/1000,.055);then=now;if(!state.paused){time+=dt;shader.uniforms.time.value=time;magicMat.uniforms.time.value=time;spark.rotation.y=time*.065;star.rotation.y=Math.atan2(cam.position.x,cam.position.z)+Math.sin(time*.3)*.11;for(let i=0;i<count;i++){sp[3*i+1]-=vel[i]*dt;sp[3*i]+=.14*Math.sin(time*.45+srandom[i]*6)*dt;if(sp[3*i+1]<.03){sp[3*i+1]=12.5;sp[3*i]=rr(-11,11);sp[3*i+2]=rr(-11,11)}}snowGeom.attributes.position.needsUpdate=true;}control.update(dt);renderer.render(scene,cam);requestAnimationFrame(frame)}requestAnimationFrame(frame);
