// Private static walkthrough only. One tab, two synthetic roles, no transport or storage.
const rows = new Map(), images = new Map(), receipts = new Map(), paid = new Set();
const names = {member:'小满', reviewer:'山野'};
const starts = '2026-12-27T00:00:00Z', ends = '2027-01-03T00:00:00Z';
const startTime = Date.parse('2026-12-27T12:00:00Z')-performance.now();
const now = () => startTime + performance.now();
let role = 'member', roleRevision = 0, targets, boundary;

export function configure(map, area) {
  targets = map.byId;
  boundary = area.boundary;
  return encode;
}
function check(ok, message) {
  if (!ok) throw Error(message);
}
function within(x, y) {
  let inside = false;
  for (let i=0, j=boundary.length-1; i<boundary.length; j=i++) {
    const [ax,ay]=boundary[i], [bx,by]=boundary[j];
    if ((ay>y)!==(by>y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
  }
  return inside;
}
function session() {
  return {role,name:names[role],points:role==='member'?paid.size*10:0,starts,ends,
    active:now()>=Date.parse(starts)&&now()<Date.parse(ends)};
}
function visible(row) {
  const result=structuredClone(row);
  if (role!=='member') delete result.driveId;
  return result;
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.');
async function encode(file) {
  check(file instanceof Blob && file.size && file.size<=12*1024**2,'请选择不超过 12 MiB 的照片');
  const first = new Uint8Array(await file.slice(0,32).arrayBuffer());
  const head = String.fromCharCode(...first);
  const heic = /^....ftyp(?:heic|heix|mif1|heif)/s.test(head);
  const png = head.startsWith('\x89PNG\r\n\x1a\n');
  check(heic || png || head.startsWith('\xff\xd8\xff'),'仅支持 JPEG、PNG 或 HEIC 静态照片');
  if (png) {
    const bytes = new DataView(await file.arrayBuffer());
    for (let i=8;i+12<=bytes.byteLength;i+=bytes.getUint32(i)+12) {
      const kind=bytes.getUint32(i+4);
      if (kind===0x49444154) break; // IDAT
      check(kind!==0x6163544c,'请改用静态 PNG 照片');
    }
  }
  const image = new Image(), canvas=document.createElement('canvas');
  image.src=URL.createObjectURL(file);
  try {
    try { await image.decode() } catch {
      throw Error(heic?'当前浏览器无法读取 HEIC，请转为 JPEG 后重试':'照片无法读取，请重新选择');
    }
    const w=image.naturalWidth, h=image.naturalHeight;
    check(w*h<=50000000,'单张照片不能超过 5000 万像素');
    const ratio=Math.min(1,1600/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.87));
    check(jpeg,'无法生成预览，请重新选择');
    return jpeg;
  } finally {
    URL.revokeObjectURL(image.src);canvas.width=canvas.height=0;
  }
}
async function submit(form,key) {
  const rev=roleRevision;
  check(role==='member'&&session().active,'请切换到活动期间的投稿成员');
  check(form.get('rightsAccepted')==='true','请先确认投稿授权');
  let ids;
  try { ids=JSON.parse(form.get('targets')) } catch { throw Error('请重新选择拍摄对象') }
  check(Array.isArray(ids)&&ids.length>=1&&ids.length<=80&&new Set(ids).size===ids.length&&
    ids.every(id=>targets.has(id)),'请选 1 到 80 个不同的建筑或路段');
  const lon=Number(form.get('lon')),lat=Number(form.get('lat'));
  check(Number.isFinite(lon)&&Number.isFinite(lat)&&within(lon,lat),'请在项目范围内标出拍摄站位');
  const note=String(form.get('note')||''),heading=form.get('heading')||null;
  const driveId=form.get('driveId')||'';
  check(!driveId||typeof driveId==='string'&&/^[A-Za-z0-9_-]{10,180}$/.test(driveId),'请检查 Drive 文件编号');
  check(note.length<=500,'备注最多 500 字');
  check(heading===null||(+heading>=0&&+heading<360),'方位应在 0 到 360 度之间，不含 360');
  const jpeg=await encode(form.get('file'));
  const stamp=await digest(await jpeg.arrayBuffer());
  const signature=await digest(new TextEncoder().encode(JSON.stringify([stamp,lon,lat,ids,note,heading,driveId])));
  check(rev===roleRevision,'试用身份已改变，请重新确认');
  const old=key&&receipts.get(key);
  if (old) {
    check(old.signature===signature,'重试资料已变化，请重新提交');
    return visible(rows.get(old.id));
  }
  check(!images.has(stamp),'这张照片已经提交过了');
  const id=crypto.randomUUID(), created=new Date(now()).toISOString();
  rows.set(id,{id,created,lon,lat,note,heading,targets:ids,name:names.member,version:1,...(driveId?{driveId}:{}),
    reason:'',award:0,status:'pending'});
  images.set(stamp,{id,jpeg});
  if (key) receipts.set(key,{id,signature});
  return visible(rows.get(id));
}
export async function preview(id) {
  const entry=[...images.values()].find(image=>image.id===id);
  check(entry,'这张照片已撤回或不存在');
  return entry.jpeg;
}
export async function request(path, {body,key}={}) {
  if (path==='session') return session();
  if (path==='role'&&body) {
    check(['member','reviewer'].includes(body.role),'无效的试用身份');
    role=body.role;roleRevision++;
    return session();
  }
  if (path==='state') {
    const ids=[...rows.values()].filter(r=>r.status==='approved').flatMap(r=>r.targets);
    return {photos:[...new Set(ids)],restored:[],needs:[]};
  }
  if (path==='photos') return body ? submit(body,key) : {rows:[...rows.values()].reverse().map(visible)};
  const [,id,op]=/^photos\/([^/]+)\/(review|withdraw)$/.exec(path)||[];
  const row=rows.get(id);
  check(row&&row.status!=='withdrawn','投稿不存在或已撤回');
  check(body?.version===row.version,'记录已更新，请刷新后重试');
  if (op==='review') {
    check(role==='reviewer'&&row.status==='pending','当前无法审核这张照片');
    const {status,reason=''}=body;
    check(['approved','retake','rejected'].includes(status),'请选择审核结果');
    check(status==='approved'||reason.trim(),'请告知作者原因');
    row.status=status;row.reason=reason.trim();row.version++;
    const day=row.created.slice(0,10);
    if (status==='approved'&&!paid.has(day)) { paid.add(day);row.award=10 }
  } else {
    check(role==='member','仅投稿人可撤回');
    for (const [hash,image] of images) if (image.id===id) images.delete(hash);
    rows.set(id,{id,name:row.name,created:row.created,status:'withdrawn',award:row.award,version:row.version+1});
  }
  return visible(rows.get(id));
}
