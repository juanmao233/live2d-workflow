import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import {init,execute} from '../flow.mjs';
import {samples,prepFiles,drawingRecord} from './fixtures.mjs';
import {stages,allIds} from '../lib/contract.mjs';
import {read,put,load,safe} from '../lib/state.mjs';
const words=['各跑完','可靠区域','采用区域','发梢追踪','最早偏离','平涂和原件','父子链','临界值两侧','固定轨迹和设备','工艺例外'];
export function learn(root,actor){
 const r=execute(['read','--by',actor],root);
 const form=read(r.file);
 form.questions.forEach((q,i)=>q.choice=q.options.findIndex(s=>s.includes(words[i]))+1);
 for(const k of Object.keys(form.application))form.application[k]='本地单测情境观察 '+k;
 put(r.file,form);execute(['qualify','--by',actor],root)
}
function create(t,authority=false){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'v57-test-'));
 t.after(()=>{if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^v57-test-[A-Za-z0-9]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true})});
 const storage=path.join(tmp,'runs'),ext=path.join(tmp,'approvals');fs.mkdirSync(ext);
 const files=samples(tmp),input=files.ref,opts={name:'TEST',authority:authority?ext:null};
 const state=init(input,opts,storage),root=state.root;const run=(...args)=>execute(args,root);return {state,input,files,opts,storage,root,run,tmp,ext};
}
function scope({root,run,files}){
 learn(root,'P');learn(root,'R');const {directory:d}=run('next','--by','P');
 const f=path.join(d,'submission.json'),s=read(f);Object.assign(s,{approach:'原图与单件逐项比对测试',differences:'本轮使用原设坐标验证单元测试'});put(f,s);
 const p=read(path.join(d,'plan.json'));
 for(const k of ['purpose','dailyCamera','device','actionLimit','hardestMotion'])p[k]='测试观察 '+k;
 for(const k of Object.keys(p.tools))p.tools[k]='单测 '+k;
 p.noChange=['眼睛轮廓','衣料体积','头顶发饰'];
 p.pilots.forEach(i=>Object.assign(i,{basis:'原设眼角',occlusion:'补下层遮挡',decision:'保留走向',test:'手势回正',expected:'原位无重影',rollback:'回平涂'}));
 p.regions[0].box=[.28,.01,.42,.28];p.regions[1].box=[.24,.01,.44,.26];p.regions[2].box=[.13,.26,.71,.55];
 p.anchors.forEach((a,i)=>a.xy=[.4,.14+.03*i]);
 put(path.join(d,'plan.json'),p);
 prepFiles(d,files);s.assets.flowGuide='flowGuide.jpg';put(f,s);put(path.join(d,'art.json'),drawingRecord());
 put(path.join(d,'brief.md'),'仅限单元测试。此文本用于自动验证工序程序的逻辑，不构成任何真实艺术生产、审批、签收或真实测试证明。');
 return run('submit','--by','P')
}
function approve(c){
 const {run}=c;const packet=run('review-packet','--by','R'),r=read(packet.file);
 r.decision='PASS';r.observation='单元测试观察，非真实制作';r.visual='单元测试视觉字段，未产生实物';
 for(const [k,q]of Object.entries(r.checks))Object.assign(q,{result:'PASS',proof:q.allowed[0],finding:'单元测试比对证据 '+k});
 put(packet.file,r);return {packet,r}
}
test('14 步覆盖 45 项且无重复',()=>{assert.equal(stages.length,14);assert.equal(new Set(allIds).size,45)});
test('投图、恢复、重复角色输入防覆盖',t=>{
 const c=create(t);assert.equal(init(c.input,c.opts,c.storage).resumed,true);
 assert.throws(()=>init(c.files.solid,c.opts,c.storage),/输入不同/);
 assert.equal(c.run('status').current,'scope');assert.ok(fs.existsSync(path.join(c.root,'审片.html')));
 assert.throws(()=>safe(c.root,'../x'),/路径/);assert.throws(()=>c.run('next','--by','P'),/核验/);
 assert.throws(()=>c.run('release'),/签收/);assert.throws(()=>c.run('qualify','--by','P'),/ENOENT/);
 c.run('read','--by','P');assert.throws(()=>c.run('qualify','--by','P'),/情境题/);
});
test('输入锁定、角色登记、缺证阻断、独立判定和回退',t=>{
 const c=create(t);scope(c);
 assert.throws(()=>c.run('review-packet','--by','P'),/自审/);
 const {packet,r}=approve(c);const orig=r.checks['43'];delete r.checks['43'];put(packet.file,r);
 assert.throws(()=>c.run('review','--by','R'),/43/);
 r.checks['43']=orig;r.checks['43'].proof='brief';put(packet.file,r);
 assert.throws(()=>c.run('review','--by','R'),/43/);
 r.checks['43'].proof='plan';put(packet.file,r);
 assert.equal(c.run('review','--by','R').current,'pilotBase');
 assert.throws(()=>c.run('issue','Eye','--by','P','--prompt','仅调整发丝材质和光色'),/步骤/);
 const d=c.run('next','--by','P').directory;
 assert.throws(()=>c.run('check','--by','P'),/approach/);
 assert.equal(c.run('status').phase,'需返修');
 assert.equal(c.run('rollback','scope','--by','P','--reason','回到第一阶段修正任务书').ready.length,0);
 assert.notEqual(c.run('next','--by','P').directory,d);
});
test('外部审批目录不接受内部自填的 PASS',t=>{
 const c=create(t,true);scope(c);const {packet,r}=approve(c);
 assert.throws(()=>c.run('review','--by','R'),/缺少文件/);
 put(packet.decisionPath,r);assert.equal(c.run('review','--by','R').current,'pilotBase')
});
test('退件、迭代、不复用旧批准',t=>{
 const c=create(t);scope(c);const {packet,r}=approve(c);r.decision='REJECT';put(packet.file,r);
 assert.equal(c.run('review','--by','R').phase,'需返修');
 c.run('submit','--by','P');const a=c.run('review-packet','--by','R');
 put(a.file,r);assert.throws(()=>c.run('review','--by','R'),/不符/)
});
test('冻结证据更改阻止开工，回退该阶段恢复',t=>{
 const c=create(t);scope(c);approve(c);c.run('review','--by','R');
 const before=load(c.root);put(safe(c.root,before.passed[0].files.brief.path),'evidence changed');
 assert.throws(()=>c.run('audit'),/失效/);
 assert.equal(c.run('rollback','scope','--by','P','--reason','修改了上游证据必须重新审核').current,'scope')
});
test('原画或事件被改写均阻断，不允许普通回退洗掉原画错误',t=>{
 const c=create(t);const s=load(c.root);const f=safe(c.root,s.cfg.originals.standing.path);
 fs.writeFileSync(f,Buffer.from('modified'));assert.throws(()=>c.run('audit'),/变更/);
 const g=safe(c.root,'ledger/0000001.json');const j=read(g);j.data.name='FAKE';put(g,j);
 assert.throws(()=>c.run('audit'),/断链/)
});

test('读册后等待目标，领取任务的协作者也不能复核该步骤',t=>{
 const c=create(t);learn(c.root,'协作者');
 assert.match(c.run('status').phase,/等待开启/);
 assert.match(fs.readFileSync(path.join(c.root,'审片.html'),'utf8'),/本地单测情境观察/);
 assert.throws(()=>c.run('check','--by','协作者'),/领取任务/);
 c.run('next','--by','协作者');
 scope(c);
 assert.throws(()=>c.run('review-packet','--by','协作者'),/自审/);
 const {packet,r}=approve(c);
 r.checks['02'].finding=r.checks['01'].finding;put(packet.file,r);
 assert.throws(()=>c.run('review','--by','R'),/重复使用/);
});
test('完整投图目录锁定头像和立绘，额外的未指定图片被拒绝',t=>{
 const c=create(t);const folder=path.join(c.tmp,'收图');fs.mkdirSync(folder);
 fs.copyFileSync(c.files.ref,path.join(folder,'正面.png'));
 fs.copyFileSync(c.files.narrow,path.join(folder,'头像.png'));
 const s=init(folder,{},c.storage);
 assert.deepEqual(Object.keys(load(s.root).cfg.originals).sort(),['portrait','standing']);
 fs.copyFileSync(c.files.solid,path.join(folder,'额外图.png'));
 assert.throws(()=>init(folder,{},c.storage),/多图/);
});

