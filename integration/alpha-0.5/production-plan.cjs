'use strict';
// Generate offline only. No network, no credentials and no writes to the target.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name+'.sql'),'utf8');
const base=read('install'),guard=read('production-binding');
if((base.match(/^begin;$/gm)||[]).length!==1||!/^commit;\s*$/.test(base.slice(base.lastIndexOf('commit;'))))throw Error('Expected one transactional install');
const plan=base.replace(/^begin;$/m,()=> 'begin;\n'+guard);
if(require.main===module)process.stdout.write(plan);
module.exports=plan;
