import * as THREE from 'three';
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js';
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const TAU=Math.PI*2;
export const benchPosition=Object.freeze({x:-3.45,y:0,z:1.85});
export const wallPosition=Object.freeze({x:3.35,y:0,z:-1.60});
export const fireplacePosition=Object.freeze({x:-1.75,y:0,z:3.08});
export function seatedPose(){
  const front=vec(-benchPosition.x,0,-benchPosition.z).normalize();
  return {eye:vec(benchPosition.x,1.42,benchPosition.z).addScaledVector(front,-.14),
    yaw:Math.atan2(front.x,front.z),pitch:.18};
}
export function seatedFov(aspect){return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(72/2))/Math.max(.32,aspect))),65,90)}
export function seatedDrag(yaw,pitch,dx,dy){return {yaw:yaw+dx*.0047,pitch:THREE.MathUtils.clamp(pitch-dy*.0045,-.83,1.48)}}
export function seatedDirection(yaw,pitch){
  return vec(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
}
export function buildCourtyard({scene,glowTex,shadow}){
  const group=new THREE.Group();group.name='Winter courtyard';scene.add(group);
  let seed=124;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rr=(a,b)=>a+(b-a)*rng();
  const mat=(color,roughness=.75,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  // Hand-painted procedural grain, no remote texture.
  const cv=document.createElement('canvas');cv.width=512;cv.height=256;
  const cx=cv.getContext('2d');cx.fillStyle='#805439';cx.fillRect(0,0,512,256);
  for(let i=0;i<420;i++){let y=rr(0,256),d=rr(-5,5);cx.strokeStyle=rng()<.56?'rgba(45,25,19,.23)':'rgba(224,171,105,.17)';cx.lineWidth=rr(.35,2.7);cx.beginPath();cx.moveTo(0,y);cx.bezierCurveTo(140,y+d,340,y-d,512,y+d);cx.stroke()}
  // Wider irregular grain bands, knots, and a subtle weathered varnish.
  for(let i=0;i<11;i++){let x=rr(10,502),y=rr(6,250);cx.save();cx.translate(x,y);cx.scale(3.3,1);for(let r=2;r<15;r+=2.5){cx.strokeStyle='rgba(51,29,18,.22)';cx.lineWidth=.55;cx.beginPath();cx.ellipse(0,0,r,r*.45,0,0,TAU);cx.stroke()}cx.restore()}
  const wood=new THREE.CanvasTexture(cv);wood.colorSpace=THREE.SRGBColorSpace;
  const timber=new THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:.016,color:0xf0d7b8,roughness:.66});
  const darkWood=mat(0x3c2b22,.84),iron=mat(0x303845,.44,.57),snow=mat(0xc2d5e2,.92);
  const brass=mat(0x997247,.35,.56);
  const boxCache=new Map();
  const box=(parent,x,y,z,w,h,d,material)=>{const rad=Math.min(.024,w*.15,h*.15,d*.15),k=[w,h,d,rad].join(',');let geo=boxCache.get(k);if(!geo){geo=new RoundedBoxGeometry(w,h,d,2,rad);boxCache.set(k,geo)}let b=new THREE.Mesh(geo,material);b.position.set(x,y,z);parent.add(b);return b};
  // Invisible selection geometry must remain sharp and larger than the visible object.
  const hitbox=(parent,x,y,z,w,h,d,material)=>{let b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);b.position.set(x,y,z);parent.add(b);return b};
  const rod=(parent,a,b,r,m)=>{let dir=b.clone().sub(a),mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),12),m);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(vec(0,1,0),dir.normalize());parent.add(mesh);return mesh};
  function contact(x,z,w,d,opacity=.62){
    let s=shadow.clone();s.material=shadow.material.clone();s.material.opacity=opacity;s.position.set(x,.026,z);s.scale.set(w/6.5,d/6.5,1);group.add(s)
  }
  // Bench, facing the tree: actual planks, legs, curved arm supports, frost on top.
  const bench=new THREE.Group();bench.name='Bench';bench.position.set(benchPosition.x,.035,benchPosition.z);bench.rotation.y=Math.atan2(-benchPosition.x,-benchPosition.z);group.add(bench);
  for(let i=0;i<5;i++)box(bench,0,.49,-.27+i*.115,2.04,.065,.105,timber);
  for(let i=0;i<4;i++){let b=box(bench,0,.74+i*.105,-.295-i*.023,2.04,.088,.056,timber);b.rotation.x=-.18;if(i===3)box(bench,0,1.107,-.36,2.06,.028,.073,snow)}
  for(const x of [-.83,.83]){
    rod(bench,vec(x,.04,-.22),vec(x,.48,-.20),.052,iron);rod(bench,vec(x,.04,.23),vec(x,.48,.22),.052,iron);
    rod(bench,vec(x,.43,-.23),vec(x,1.12,-.38),.046,iron);rod(bench,vec(x,.12,-.22),vec(x,.12,.23),.037,iron);
    rod(bench,vec(x,.51,.22),vec(x,.76,.18),.031,iron);rod(bench,vec(x,.76,.18),vec(x,.76,-.29),.038,iron);
    box(bench,x,.77,-.06,.13,.055,.52,timber);
    for(let i=0;i<4;i++){let fastener=new THREE.Mesh(new THREE.SphereGeometry(.022,8,6),brass);fastener.position.set(x,.74+i*.105,-.258-i*.023);bench.add(fastener)}
  }
  contact(benchPosition.x,benchPosition.z,3.3,1.65);
  // A deliberately blank freestanding noticeboard, with a snow-capped pitched canopy.
  const wall=new THREE.Group();wall.name='Message board';wall.position.set(wallPosition.x,.08,wallPosition.z);wall.rotation.y=Math.atan2(-wallPosition.x,-wallPosition.z)+.12;group.add(wall);
  const board=mat(0x684a34,.92);
  box(wall,0,1.58,-.03,2.16,1.40,.14,board);
  for(let i=0;i<6;i++)box(wall,0,1.02+i*.226,.054,2.01,.198,.023,timber);
  for(const side of [-1,1]){box(wall,side*1.13,1.18,-.08,.15,2.37,.15,darkWood);box(wall,side*1.10,1.59,.065,.12,1.51,.10,darkWood);box(wall,side*1.13,.1,-.08,.29,.18,.3,iron)}
  box(wall,0,.87,.062,2.3,.13,.115,darkWood);box(wall,0,2.29,.062,2.3,.13,.115,darkWood);
  for(const side of [-1,1]){
    let b=box(wall,0,2.43,side*.16,2.55,.105,.40,darkWood);b.rotation.x=side*.32;
    let cap=box(wall,0,2.49,side*.16,2.57,.045,.405,snow);cap.rotation.x=side*.32;
  }
  // Small lantern above the board; no written notes on the exterior.
  box(wall,0,2.23,.25,.12,.15,.13,iron);box(wall,0,2.07,.25,.15,.033,.15,iron);
  const lanternMat=new THREE.MeshBasicMaterial({color:0xffd19b});
  box(wall,0,2.14,.25,.085,.105,.085,lanternMat);
  const lan=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffc581,transparent:true,opacity:.32,depthWrite:false,blending:THREE.AdditiveBlending}));lan.position.set(0,2.14,.26);lan.scale.set(.70,.70,1);wall.add(lan);
  contact(wallPosition.x,wallPosition.z,3.1,1.8,.5);
  // One unprinted sheet per message. Seeded by the ordinal so existing cards
  // stay in the same position when new messages arrive. Never receives message text.
  const noteLayer=new THREE.Group();noteLayer.name='Blank message papers';wall.add(noteLayer);
  const paperGeo=new THREE.PlaneGeometry(1,1);
  const paperMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.94,metalness:0,side:THREE.DoubleSide});
  const shadowMat=new THREE.MeshBasicMaterial({color:0x302316,transparent:true,opacity:.20,depthWrite:false,side:THREE.DoubleSide});
  const pinGeo=new THREE.SphereGeometry(.009,7,5);
  const pinMat=new THREE.MeshStandardMaterial({color:0xb99150,roughness:.42,metalness:.5});
  let paperMesh=null,paperShadow=null,pins=null,visibleNotes=-1,noteCapacity=0;
  const noteDummy=new THREE.Object3D();
  function noteRandom(i,j){let n=Math.imul(i+51,0x9e3779b1)^Math.imul(j+19,0x85ebca6b);n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296}
  function setMessageCount(total){
    let exact=Math.max(0,Math.floor(Number(total)||0));if(!Number.isFinite(exact))return;
    // Physical display saturates rather than allocating unbounded geometry.
    let n=Math.min(exact,4096);noteLayer.userData.messageCount=exact;
    if(n===visibleNotes)return;visibleNotes=n;
    if(n>noteCapacity){
      const cap=Math.max(16,2**Math.ceil(Math.log2(n)));if(paperMesh){noteLayer.remove(paperMesh,paperShadow,pins);paperMesh.dispose();paperShadow.dispose();pins.dispose()}
      paperMesh=new THREE.InstancedMesh(paperGeo,paperMat,cap);
      paperShadow=new THREE.InstancedMesh(paperGeo,shadowMat,cap);
      pins=new THREE.InstancedMesh(pinGeo,pinMat,cap);
      for(const m of [paperMesh,paperShadow,pins])m.frustumCulled=false;
      noteLayer.add(paperShadow,paperMesh,pins);noteCapacity=cap;
    }
    if(!paperMesh)return;
    for(let i=0;i<n;i++){
      let x=(noteRandom(i,0)-.5)*1.43,y=1.15+noteRandom(i,1)*.86;
      let w=.16+noteRandom(i,2)*.12,h=.21+noteRandom(i,3)*.16;
      let a=(noteRandom(i,4)-.5)*.51,z=.078+.060*i/Math.max(n,100);
      noteDummy.position.set(x+.008,y-.007,z-.0011);noteDummy.rotation.set(0,0,a);noteDummy.scale.set(w+.008,h+.008,1);noteDummy.updateMatrix();paperShadow.setMatrixAt(i,noteDummy.matrix);
      noteDummy.position.set(x,y,z);noteDummy.scale.set(w,h,1);noteDummy.updateMatrix();paperMesh.setMatrixAt(i,noteDummy.matrix);
      const tint=new THREE.Color().setRGB(1,.975+noteRandom(i,5)*.025,.936+noteRandom(i,6)*.055);paperMesh.setColorAt(i,tint);
      noteDummy.position.set(x-Math.sin(a)*(h*.40),y+Math.cos(a)*(h*.40),z+.007);noteDummy.rotation.set(0,0,0);noteDummy.scale.setScalar(1);noteDummy.updateMatrix();pins.setMatrixAt(i,noteDummy.matrix);
    }
    for(const m of [paperMesh,paperShadow,pins]){m.count=n;m.instanceMatrix.needsUpdate=true}
    if(paperMesh.instanceColor)paperMesh.instanceColor.needsUpdate=true;
  }
  setMessageCount(0);
  // Low stone hearth, split logs and a restrained animated procedural flame.
  const fire=new THREE.Group();fire.position.set(fireplacePosition.x,.04,fireplacePosition.z);group.add(fire);
  const stones=[0x6c6970,0x77767b,0x565a63].map(c=>mat(c,.95));
  const stoneGeo=new THREE.IcosahedronGeometry(1,2);let stp=stoneGeo.attributes.position,sc=[];for(let i=0;i<stp.count;i++){let x=stp.getX(i),y=stp.getY(i),z=stp.getZ(i);let n=1+.085*Math.sin(x*6.2+y*4.8)*Math.cos(z*5.7-y*4.4);stp.setXYZ(i,x*n,y*n,z*n);let grain=.83+.13*Math.sin(x*12+y*16+z*9);sc.push(grain,grain,grain)}stoneGeo.setAttribute('color',new THREE.Float32BufferAttribute(sc,3));stones.forEach(m=>m.vertexColors=true);
  for(let i=0;i<15;i++){let a=i*TAU/15,stone=new THREE.Mesh(stoneGeo,stones[i%3]);stone.position.set(Math.cos(a)*.52,.15,Math.sin(a)*.52);stone.scale.set(rr(.135,.20),rr(.12,.19),rr(.13,.20));stone.rotation.set(rr(0,1),rr(0,6.28),rr(0,1));fire.add(stone)}
  const ash=new THREE.Mesh(new THREE.CircleGeometry(.44,28),mat(0x272327));ash.rotation.x=-Math.PI/2;ash.position.y=.05;fire.add(ash);
  const barkCanvas=document.createElement('canvas');barkCanvas.width=256;barkCanvas.height=128;const bc=barkCanvas.getContext('2d');bc.fillStyle='#513324';bc.fillRect(0,0,256,128);
  for(let i=0;i<180;i++){let x=rr(0,256);bc.strokeStyle=rng()<.48?'rgba(17,12,12,.40)':'rgba(153,99,56,.28)';bc.lineWidth=rr(.4,3);bc.beginPath();bc.moveTo(x,0);bc.bezierCurveTo(x+rr(-5,5),38,x+rr(-5,5),82,x+rr(-3,3),128);bc.stroke()}
  const barkTex=new THREE.CanvasTexture(barkCanvas);barkTex.colorSpace=THREE.SRGBColorSpace;
  const bark=new THREE.MeshStandardMaterial({map:barkTex,bumpMap:barkTex,bumpScale:.018,roughness:.92});const cut=mat(0x89613c,.88);
  for(let i=0;i<5;i++){let a=i*Math.PI/3+rr(-.2,.2),y=.11+i*.038,r=rr(.055,.081),len=rr(.47,.66),dir=vec(Math.sin(a),0,Math.cos(a));let log=new THREE.Mesh(new THREE.CylinderGeometry(r*.88,r,len,15),[bark,cut,cut]);log.position.set(0,y,0);log.quaternion.setFromUnitVectors(vec(0,1,0),dir);fire.add(log);
    for(let side of [-1,1]){for(let j=1;j<=3;j++){let ring=new THREE.Mesh(new THREE.TorusGeometry(r*j/4,.0023,4,24),darkWood);ring.quaternion.setFromUnitVectors(vec(0,0,1),dir);ring.position.copy(dir).multiplyScalar(side*(len/2+.001));ring.position.y=y;fire.add(ring)}}}
  const emberMat=new THREE.MeshStandardMaterial({color:0x441a09,emissive:0xff5009,emissiveIntensity:1.9,roughness:1});
  for(let i=0;i<14;i++){let ember=new THREE.Mesh(new THREE.SphereGeometry(rr(.014,.034),6,5),emberMat);ember.position.set(rr(-.28,.28),rr(.075,.13),rr(-.26,.26));ember.scale.y=.4;fire.add(ember)}

  let flameUniforms={t:{value:0}};
  const flameMat=new THREE.ShaderMaterial({uniforms:flameUniforms,side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float t;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
    void main(){float y=vUv.y;float x=(vUv.x-.5)*2.;float sway=.16*sin(y*11.-t*3.3)+.12*sin(y*23.-t*5.);float n=noise(vec2(x*4.,y*7.-t*2.9));float width=.85*pow(max(.0,1.-y),.7);float a=1.-smoothstep(width*.55,width+.045,abs(x+sway)+(n-.5)*.24);a*=smoothstep(0.,.10,y)*(1.-smoothstep(.78,1.,y));vec3 c=mix(vec3(1.,.18,.015),vec3(1.,.74,.25),clamp(1.-y+(.5-n)*.42,0.,1.));gl_FragColor=vec4(c,a*(.46+n*.3));}`});
  for(let i=0;i<3;i++){const f=new THREE.Mesh(new THREE.PlaneGeometry(.91,1.07),flameMat);f.position.y=.67;f.rotation.y=i*Math.PI/3;fire.add(f)}
  const firelight=new THREE.PointLight(0xff852b,9,5.3,2);firelight.position.set(0,.48,0);fire.add(firelight);
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xff7d2a,transparent:true,opacity:.27,depthWrite:false,blending:THREE.AdditiveBlending}));glow.position.y=.55;glow.scale.set(2.4,1.8,1);fire.add(glow);
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(4.6,4.6),new THREE.MeshBasicMaterial({map:glowTex,color:0xff944b,transparent:true,opacity:.31,depthWrite:false,blending:THREE.AdditiveBlending}));pool.rotation.x=-Math.PI/2;pool.position.set(fireplacePosition.x,.032,fireplacePosition.z);group.add(pool);
  const emberN=45,ep=new Float32Array(emberN*3),speeds=new Float32Array(emberN),phases=new Float32Array(emberN);
  for(let i=0;i<emberN;i++){ep.set([rr(-.25,.25),rr(.2,1.8),rr(-.25,.25)],3*i);speeds[i]=rr(.2,.75);phases[i]=rr(0,6.28)}
  const eg=new THREE.BufferGeometry();eg.setAttribute('position',new THREE.BufferAttribute(ep,3));
  const embers=new THREE.Points(eg,new THREE.PointsMaterial({color:0xffac47,size:.038,map:glowTex,transparent:true,opacity:.77,depthWrite:false,blending:THREE.AdditiveBlending}));fire.add(embers);
  // Inert invisible selectors: the real three-dimensional objects are clicked.
  const pickMat=new THREE.MeshBasicMaterial({visible:false}); 
  const benchPick=hitbox(bench,0,.60,-.04,2.30,1.20,.75,pickMat);benchPick.userData.action='bench';
  const wallPick=hitbox(wall,0,1.57,0,2.5,1.75,.35,pickMat);wallPick.userData.action='wall';
  const targets=[benchPick,wallPick];
  function animate(t,dt,on=true){
    flameUniforms.t.value=t;
    const flicker=.84+.17*Math.sin(t*10.2)+.07*Math.sin(t*17.1+.9);
    firelight.intensity=on?10.4*flicker:0;glow.material.opacity=on?.3*flicker:0;pool.material.opacity=on?.34*flicker:0;
    for(let i=0;i<emberN;i++){ep[i*3+1]+=speeds[i]*dt;ep[i*3]+=.07*Math.sin(t+phases[i])*dt;if(ep[i*3+1]>1.9){ep[i*3+1]=.2;ep[i*3]=rr(-.18,.18);ep[i*3+2]=rr(-.18,.18)}}eg.attributes.position.needsUpdate=true;
  }
  return {bench,wall,fire,targets,animate,setMessageCount,noteLayer,anchors:{bench:vec(benchPosition.x,1.37,benchPosition.z),wall:vec(wallPosition.x,2.73,wallPosition.z)}};
}
