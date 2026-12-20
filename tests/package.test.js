import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configured} from '../cloud.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('package is unconfigured and V2 buyer/admin entry points exist',()=>{
 assert.equal(configured,false);
 assert.match(read('index.html'),/app\.js/);
 assert.match(read('admin.html'),/app\.js/);
 assert.match(read('config.js'),/YOUR_PUBLISHABLE_KEY/);
 assert.match(read('app.js'),/pathname\.endsWith\('\/admin\.html'\)/);
});
test('configuration gate renders safely instead of pretending to be online',async()=>{
 const nodes=new Map(),node=(id)=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',classList:{add(){},remove(){}},addEventListener(){},close(){},open:false});return nodes.get(id)};
 globalThis.document={querySelector:node,body:{classList:{add(){},remove(){}}},addEventListener(){}};
 globalThis.location={pathname:'/Procura.prototype/',protocol:'https:'};
 await import('../app.js');
 assert.match(node('#main').innerHTML,/configuration required/);
 assert.equal(node('#bottomnav').innerHTML,'');
});
test('SQL contains explicit RLS, MFA gate, private queue and narrow mail RPC',()=>{
 const sql=read('backend/01-schema.sql');
 for(const t of ['procura_profiles','procura_requests','procura_settings','procura_suppliers'])assert.match(sql,new RegExp(t+' enable row level security'));
 assert.match(sql,/auth\.jwt\(\)->>'aal'.*='aal2'/);
 assert.match(sql,/revoke all on public\.procura_settings/);
 assert.match(sql,/for update skip locked/);
 assert.match(sql,/extensions\.digest\(p_secret,'sha256'\)/);
 assert.match(sql,/not admin and r\.owner_id<>u/);
});
