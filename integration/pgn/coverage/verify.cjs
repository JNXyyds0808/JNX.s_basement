const assert=require('node:assert/strict');
const {render,roads,buildings}=require('./render.cjs');
module.exports=async({api,sql,as,bad,batch,write,script,alice,bob,dot,owner,guest,id,sid})=>{
 const map=async(u=null)=>(await as(u,'select public.pgn_coverage() as ids'))[0].ids;
 const archive=async(u,op='list',body={})=>(await as(u,'select public.pgn_archive($1,$2) as result',[op,body]))[0].result;
 const [a,b]=roads,[c]=buildings;
 async function memberPost(user,targets){
   const data=batch();data.info={...data.info,targets};
   const r=await api(user,'reserve',data);
   await write(user,r.id+'/'+r.files[0].id);
   await api(user,'finish',{id:r.id});await api(dot,'claim',{id:r.id,version:2});
   await api(dot,'submit',{id:r.id,version:3,folder:id(),note:'not public'});
   return {id:r.id,version:4,review:'reviewed',result:'approved'};
 }
 const previous=await memberPost(alice,[a,b]);
 await api(owner,'decide',previous);
 await sql(render());
 const optional=require('../review-optional/migration.cjs');
 await sql(optional());
 assert.deepEqual(await map(),[a,b]);assert.deepEqual(await map(bob),[a,b]);
 console.log('PASS retrospective lighting, anonymous map and no metadata');
 for(const u of [null,bob,dot,owner,guest]){
   await bad(as(u,'select * from pgn_private.drive_batch'));
   await bad(as(u,'select * from pgn_private.map_object'));
   await bad(as(u,'insert into pgn_private.drive_batch default values'));
 }
 const data={request:id(),folder:id(),title:'batch',note:'test',rows:Array.from({length:140},(_,n)=>({ref:'image-'+n,targets:[a,c]}))};
 for(const u of [null,alice,bob,guest]){await bad(archive(u));await bad(archive(u,'submit',data))}
 await bad(archive(owner,'submit',data));
 const invalid='B-FFFFFFFFFF';
 await bad(memberPost(bob,[invalid]));
 for (const rows of [[],[{ref:'x',targets:[]}],[{ref:'bad/secret',targets:[a]}],[{ref:'x',targets:[invalid]}],
    [{ref:'x',targets:[a]},{ref:'X',targets:[c]}],[{ref:'x',targets:[a],url:'blocked'}]])
   await bad(archive(dot,'submit',{...data,rows}));
 const [drive,again]=await Promise.all([archive(dot,'submit',data),archive(dot,'submit',data)]);
 assert.equal(drive,again);
 await bad(archive(dot,'submit',{...data,request:id()}));
 await bad(archive(dot,'submit',{...data,title:'changed'}));
 assert.equal((await archive(owner))[0].rows.length,140);assert.deepEqual(await map(),[a,b]);
 const action={id:drive,review:null};
 await bad(archive(owner,'approve',{...action,review:'x'.repeat(501)}));
 await bad(archive(dot,'approve',action));await bad(archive(alice,'approve',action));
 const both=await Promise.allSettled([archive(owner,'approve',action),archive(owner,'approve',action)]);
 assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
 assert.deepEqual(await map(),[c,a,b]);
 await api(alice,'withdraw',{id:previous.id,version:5});
 assert.deepEqual(await map(),[c,a]);
 const after=await memberPost(bob,[b,c]);
 await bad(api(owner,'decide',{...after,review:'x'.repeat(801)}));
 after.review='   ';
 assert.deepEqual(await map(),[c,a]);await api(owner,'decide',after);
 assert.equal((await api(bob,'history')).find(t=>t.id===after.id).review,null);
 assert.equal((await archive(owner))[0].review,null);
 assert.deepEqual(await map(),[c,a,b]);
 await bad(archive(dot,'revoke',action));await bad(archive(owner,'revoke',action));
 await archive(owner,'revoke',{...action,review:'retract'});
 assert.deepEqual(await map(),[c,b]);
 const newer=await archive(dot,'submit',{...data,request:id()});
 await archive(owner,'reject',{id:newer,review:'fix'});
 assert.equal((await archive(owner)).find(t=>t.id===newer).review,'fix');
 await sql(optional(true));await sql(optional());
 console.log('PASS empty approval comments, length limits, revocation guard and code rollback');
 assert.deepEqual(await map(),[c,b]);
 await sql('delete from auth.sessions where id=$1',[sid]);await bad(archive(dot));
 await sql(script('../coverage/pause'));await bad(map());await bad(archive(owner));
 await sql(script('../coverage/resume'));assert.deepEqual(await map(),[c,b]);assert.equal((await archive(owner)).length,2);
 console.log('PASS member/Drive approvals, 140 rows, permissions, bad ID, replay, concurrency, overlap, withdrawal, revoke, reject, expired session, pause and restore');
};
