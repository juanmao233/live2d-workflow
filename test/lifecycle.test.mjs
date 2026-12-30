// Exercise the actual scheduler and file transitions in a disposable, isolated process.
// The binary readers are stubbed only in this test process. No render, signature or art claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {registerHooks} from 'node:module';
import {PNG} from 'pngjs';
import {put,read,hashFile,load} from '../lib/state.mjs';
import {samples,prepFiles,drawingRecord} from './fixtures.mjs';
import {stages} from '../lib/contract.mjs';
const stub={
 'vision.mjs':'export const imageInfo=()=>({format:"png",background:"alpha",width:10,height:10});export const compareImages=()=>({ok:true,metrics:{},issues:[]})',
 'assets.mjs':'export const inspectAsset=(f,k)=>({frames:10,width:10,height:10,layers:4,modelSha256:globalThis.__v57SIM.model,bindings:["rig.json"],entries:[{path:"rig.json",sha256:globalThis.__v57SIM.rig}]});export const verifyRuntimeMatch=()=>({ok:true}); export const verifyPsdPreview=()=>({ok:true})',
 'native.mjs':'import fs from "node:fs";export const nativeDoctor=()=>({});import {createHash} from "node:crypto";export function verifyNeutral(z,d,t,s,f){const r={};for(const k of ["neutral","black","white","matte"]){const b="TEST "+k;fs.writeFileSync(k==="neutral"?f:f+"."+k+".png",b);r[k+"Sha256"]=createHash("sha256").update(b).digest("hex")}fs.writeFileSync(f+".native.json",JSON.stringify(r));return {frames:3}}'
};
const hooks=registerHooks({load(url,ctx,next){const key=url.split('/').at(-1);if(Object.hasOwn(stub,key))return {source:stub[key],format:'module',shortCircuit:true};return next(url,ctx)}});
globalThis.__v57SIM={};
const {init,execute}=await import('../flow.mjs');
hooks.deregister();
function fill(f,v){put(f,v);return f}
test('模拟媒体接口，真实走完两轮头肩先验、材质派发、全部阶段、签收和发布；不使用真实项目',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'v57-life-'));
 t.after(()=>{if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^v57-life-[A-Za-z0-9]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true})});
 const pics=samples(tmp),base=pics.ref,root=init(base,{name:'SIMULATED'},tmp).root;
 const call=(...p)=>execute(p,root),act=(verb,...p)=>call(verb,...p,'--by','Producer');
 const words=['各跑完','可靠区域','采用区域','发梢追踪','父子链','最早偏离','平涂和原件','临界值两侧','固定轨迹和设备','工艺例外'];
 for(const a of ['Producer','Reviewer']){
  const f=call('read','--by',a).file,r=read(f);
  r.questions.forEach(q=>q.choice=q.options.findIndex(s=>words.some(w=>s.includes(w)))+1);
  for(const k in r.application)r.application[k]='TEST ROLE '+k;
  fill(f,r);call('qualify','--by',a)
 }
 // Single numeric measurement, independent of the separate PNG and mask tests.
 const realRead=PNG.sync.read;
 t.mock.method(PNG.sync,'read',buf=>{if(buf[0]===137)return realRead(buf);const s=buf.toString(),v=s.includes('positive')?20:s.includes('negative')?10:s.includes('mask')?255:s.includes('paint/')?50:30;return {data:Buffer.from([v,v,v,255]),width:1,height:1}});
 const seen=[],motions=globalThis.__v57SIM;
 for(let i=0;i<15;i++){
  const q=act('next'),id=q.current,d=q.directory,get=f=>path.join(d,f),f=get('submission.json'),form=read(f);
  seen.push([id,q.headOnly]);
  Object.assign(form,{approach:'UNIT TEST METHOD',differences:'UNIT TEST VARIATION'});fill(f,form);
  for(const [k,n] of Object.entries(form.assets))if(!fs.existsSync(get(n)))fill(get(n),n.endsWith('.json')?{test:'SIMULATED '+k}:'TEST ONLY '+id+' '+n+' aabbccddeeffgghhiijjkkllmmnnooppqqrrssttuuvvwwxx');
  if(id==='scope'){
   const p=read(get('plan.json'));for(const k of ['purpose','dailyCamera','device','actionLimit','hardestMotion'])p[k]='TEST '+k;
   for(const k in p.tools)p.tools[k]='TEST '+k;
   p.noChange=['TEST 1','TEST 2','TEST 3'];p.pilots.forEach(a=>Object.assign(a,{basis:'TEST',occlusion:'TEST',decision:'TEST',test:'TEST',expected:'TEST',rollback:'TEST'}));
   p.regions.forEach((r,j)=>r.box=[.1,.1*j,.4,.2]);p.anchors.forEach((a,j)=>a.xy=[.1,.1*j]);fill(get('plan.json'),p);
   prepFiles(d,pics);fill(get('art.json'),drawingRecord());
  }
  if(form.assets.objects){
   const p=read(get('objects.json'));if(id==='flat')p.items.push({...p.items[2],id:'Fourth',path:'items/Fourth.png'});
   for(const a of p.items){Object.assign(a,{layer:'TEST',origin:[0,0],hidden:'TEST',flow:'TEST'});fill(get(a.path),a.path)}
   fill(get('objects.json'),p)
  }
  if(id==='pilotBase'){
   const a=read(get('trial.json'));
   Object.assign(a,{id:read(get('objects.json')).items[0].id,move:'TEST',observation:'TEST',correction:'TEST'});
   for(const k of ['home','solo','positive','negative','restored'])fill(get(a[k]),'TEST trial '+k);
   fill(get('trial.json'),a);
  }
  if(form.assets.shadows){
   const p=read(get('shadows.json'));for(const a of p.items){a.self='TEST';fill(get(a.path),a.path);fill(get(a.mask),a.mask)}
   p.items[0].casts.push({source:p.items[1].id,disappear:'TEST'});fill(get('shadows.json'),p)
  }
  if(form.assets.head||form.assets.painted){
   const f=get(form.assets.head||form.assets.painted),p=read(f);
   if(form.assets.head)assert.throws(()=>act('issue','Cloth','--prompt','TEST MATERIAL'),/头肩/);
   for(const a of p.items){
    if(a.job)continue;
    const issued=act('issue',a.id,'--prompt','TEST MATERIAL');
    assert.equal(issued.inputs.length,4);
    assert.throws(()=>act('issue',a.id,'--prompt','TEST MATERIAL'),/任务/);
    const raw=fill(get(a.id+'-raw.png'),'SIM '+a.id);
    a.job=act('receive',a.id,raw,'--tool','TEST').job;
    a.reason='TEST COLOR';fill(get(a.path),a.path)
   }
   fill(f,p)
  }
  if(id==='pilotRun'){
   const p=read(get('results.json'));const pass=load(root).passed.find(x=>x.stage==='pilotPaint');
   p.items.forEach(a=>{
    assert.equal(a.staticSha256,pass.files['result_'+a.id].sha256);
    assert.equal(hashFile(get('static/'+a.id+'.png')),a.staticSha256);
    Object.assign(a,{input:'TEST',frame:1,reset:'TEST',finding:'TEST',mapping:'TEST MAPPING'});
    fill(get(a.firstView),'FIRST VIEW '+a.id)
   });
   const good=p.items[0].staticSha256;p.items[0].staticSha256='bad';fill(get('results.json'),p);
   assert.throws(()=>act('check'),/G03/);
   p.items[0].staticSha256=good;fill(get('results.json'),p);
   const src=get('static/'+p.items[0].id+'.png'),bytes=fs.readFileSync(src);
   fill(src,'DIFFERENT INPUT');assert.throws(()=>act('check'),/G03/);fs.writeFileSync(src,bytes);
   const first=get(p.items[0].firstView),frame=fs.readFileSync(first);
   fs.copyFileSync(src,first);assert.throws(()=>act('check'),/首帧对照/);fs.writeFileSync(first,frame)
  }
  if(id==='handoff'||id==='minimum'){
   const f=get(id==='handoff'?'clean.json':'mapping.json'),p=read(f);
   for(const a of p.items){if(id==='minimum'){a.motion=[a.id];a.reason='TEST'}else{fill(get(a.solo),a.solo);fill(get(a.group),a.group);a.finding='TEST OBSERVATION'}}
   fill(f,p)
  }
  if(id==='space')fill(get('projection.json'),{camera:{x:1},surfaces:[1],heldOut:[5],errors:[.01]});
  if(id==='motion'){
   fill(get('tests.json'),{frames:2,flips:0,collapsed:0,visibleErrors:0,reset:'TEST',limits:'TEST'});
   fill(get('trace.json'),[{}, {Eye:1}]);fill(get('rig.json'),{meshes:[1],params:[1]});
   motions.model=hashFile(get('model.moc3'));motions.rig=hashFile(get('rig.json'))
  }
  if(id==='candidate')fill(get('experience.json'),Object.fromEntries(Object.keys(read(get('experience.json'))).map(k=>[k,'TEST '+k])));
  if(id==='candidate')fill(get('rebuild.json'),{sourceRoot:'src',isolatedRoot:'rebuilt',command:'TEST',core:'TEST',referenceFrame:'TEST',deviceTest:'untested',caveats:'TEST'});
  act('submit');const ticket=call('review-packet','--by','Reviewer'),proof=read(ticket.file);
  for(const [key,k]of Object.entries(proof.checks))Object.assign(k,{result:'PASS',finding:'TEST OBS '+key,proof:k.allowed[0]});
  Object.assign(proof,{decision:'PASS',observation:'TEST OBSERVATIONS',visual:'TEST VISUAL'});fill(ticket.file,proof);
  const extra={scope:'prepFlow',pilotBase:'negative',pilotPaint:!q.headOnly&&'static_Eye',pilotRun:'first_Cloth'}[id];
  if(extra){
   const check=proof.checks[extra];assert.ok(check);delete proof.checks[extra];fill(ticket.file,proof);
   assert.throws(()=>call('review','--by','Reviewer'),new RegExp(extra));proof.checks[extra]=check;fill(ticket.file,proof);
  }
  call('review','--by','Reviewer')
 }
 assert.deepEqual(seen.filter(p=>p[1]).map(p=>p[0]),['pilotPaint','paint']);
 assert.deepEqual([...new Set(seen.map(p=>p[0]))],stages.slice(0,-1).map(s=>s.id));
 const fin=call('audit');assert.equal(fin.current,'approval');
 assert.throws(()=>call('release'),/签收/);
 assert.throws(()=>call('accept','--by','Producer','--sha',fin.candidate,'--reason','TEST ONLY'),/创作者/);
 assert.throws(()=>call('accept','--by','Tester','--sha','incorrect','--reason','TEST ONLY'),/摘要/);
 call('accept','--by','Tester','--sha',fin.candidate,'--reason','SYNTHETIC TEST ONLY');call('release');
 assert.equal(call('audit').phase,'已发布');assert.ok(load(root).released.files.manifest);
 assert.throws(()=>call('release'),/签收/)
})
