import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {HOME,MANUAL,book,brief,list,stages} from './contract.mjs';
export {HOME};
export const sha=b=>createHash('sha256').update(b).digest('hex');
export function need(cond,msg){if(!cond)throw Error(msg)}
export function textVal(x,n=3){return typeof x==='string'&&x.trim().length>=n&&!/^(?:待填|待核|待定|待审|TODO|TBD|UNKNOWN|null|N\/A|PASS|通过|无问题|暂无|示例|\?+|\.{2,})$/i.test(x.trim())}
export const cleanId=x=>{need(typeof x==='string'&&/^[\p{L}\d_-]{1,70}$/u.test(x)&&!/^(?:CON|PRN|AUX|NUL|LPT\d|COM\d)$/i.test(x),'项目名或身份仅可使用文字、数字、下划线和横线');return x};
export const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
export const mkdir=f=>fs.mkdirSync(f,{recursive:true});
export function put(f,data,newOnly=false){
 mkdir(path.dirname(f));const txt=typeof data==='string'?data:JSON.stringify(data,null,2)+'\n';
 if(newOnly)return fs.writeFileSync(f,txt,{flag:'wx'});
 if(fs.existsSync(f))need(!fs.lstatSync(f).isSymbolicLink(),'拒绝链接写入');
 const tmp=f+'.'+randomUUID()+'.tmp';fs.writeFileSync(tmp,txt,{flag:'wx'});fs.renameSync(tmp,f)
}
export function safe(root,key,exists=true){
 need(typeof key==='string'&&key.length>0&&!path.isAbsolute(key)&&!/[\\:<>|"?*\x00-\x1f]/.test(key),'文件路径须为相对路径并使用 / '+key);
 const parts=key.split('/');let f=root;
 need(!fs.lstatSync(root).isSymbolicLink(),'工作区不能是链接');
 for(const part of parts){
  need(part&&part!=='.'&&part!=='..'&&!/[ .]$/.test(part)&&!/^(?:CON|PRN|AUX|NUL|LPT\d|COM\d)(?:\.|$)/i.test(part),'路径越界或不支持 '+key);
  f=path.join(f,part);
  if(fs.existsSync(f))need(!fs.lstatSync(f).isSymbolicLink(),'证据、输出和目录不能是链接 '+key);
 }
 if(exists)need(fs.existsSync(f),'缺少文件 '+key);
 return f
}
export function hashFile(f){
 const s=fs.statSync(f);need(s.isFile()&&s.size>0,'空文件或非文件 '+path.basename(f));
 const h=createHash('sha256'),fd=fs.openSync(f,'r'),b=Buffer.allocUnsafe(1024*1024);
 try{let n;while((n=fs.readSync(fd,b,0,b.length,null)))h.update(b.subarray(0,n));return h.digest('hex')}
 finally{fs.closeSync(fd)}
}
export const rel=(root,file)=>path.relative(root,file).split(path.sep).join('/');
export function fileRef(root,file){return {path:rel(root,file),sha256:hashFile(file),bytes:fs.statSync(file).size}}
export function verifyFile(root,ref){
 const f=safe(root,ref.path);need(fs.statSync(f).size===ref.bytes&&hashFile(f)===ref.sha256,'内容变更 '+ref.path);return f
}
export function copyIn(root,src,to,expected){
 const dest=safe(root,to,false);mkdir(path.dirname(dest));fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL);
 const out=fileRef(root,dest);if(expected)need(out.sha256===expected,'复制过程中内容变更 '+to);
 return out
}
export function policy(){
 const files=[book,'自动验收操作.md','视觉验收.md','工程证据.md',...fs.readdirSync(path.join(MANUAL,'03_新角色模板')).sort().map(n=>'03_新角色模板/'+n)];
 const manual=sha(files.map(n=>n+':'+hashFile(safe(MANUAL,n))).join('\n'));
 const engineFiles=['AGENTS.md','flow.mjs','tools/CorePlayer.cs','ui/report.mjs','package-lock.json',...fs.readdirSync(path.join(HOME,'lib')).filter(n=>n.endsWith('.mjs')).sort().map(n=>'lib/'+n)];
 const engine=sha(engineFiles.map(n=>n+':'+hashFile(safe(HOME,n))).join('\n'));
 return {manual,engine}
}
export function exclusive(root,fn){
 const lock=safe(root,'.writing',false);
 try{fs.writeFileSync(lock,JSON.stringify({pid:process.pid,started:new Date().toISOString()}),{flag:'wx'})}
 catch(e){if(e.code==='EEXIST')throw Error('已有写入任务。若进程中断，检查 .writing 的 PID 已退出后，先保留备份再移走此锁');throw e}
 try{return fn()}finally{fs.unlinkSync(lock)}
}
const current=(st)=>stages[st.passed.length]?.id??'release';
function apply(st,e){
 const d=e.data;const stage=current(st);
 if(e.type==='init'){
  need(!st.cfg&&e.seq===1,'项目头重复');st.cfg=d;st.generation=e.seq
 }else if(e.type==='revalidated'){
  need(e.stage===stage&&e.previous===d.previousHead,'复验链断裂');
  bindRecheck(st,d);
  st.cfg={...st.cfg,...{manual:d.to.manual,engine:d.to.engine}};st.revalidation=d;
  st.legacyActors=st.actors;st.actors=Object.create(null);st.makers=[];st.generation=e.seq
 }else if(e.type==='qualified')st.actors[d.actor]=d;
 else if(e.type==='rollback'){
  const i=stages.findIndex(x=>x.id===d.to);need(i>=0&&i<=st.passed.length&&!st.released,'退回顺序异常');
  st.passed.length=i;st.headProof=null;st.pending=null;st.jobs={};st.makers=[];st.generation=e.seq;st.issues=[d.reason]
 }else{
  need(stage===e.stage,'工序记录次序错误 '+e.stage);
  if(e.type==='opened'){need(!st.pending&&Object.hasOwn(st.actors,d.actor),'任务领取身份无效');st.makers.push(d.actor)}
  else if(e.type==='issued'){st.jobs[d.id]=d}
  else if(e.type==='received'){need(st.jobs[d.id],'没有对应任务');Object.assign(st.jobs[d.id],d)}
  else if(e.type==='rejectedJob'){delete st.jobs[d.id];st.issues=[d.reason]}
  else if(e.type==='checkedFail'){st.issues=d.issues}
  else if(e.type==='submitted'){need(!st.pending,'重复提审');st.pending={...d,receipt:e.hash};st.issues=[]}
  else if(e.type==='rejected'){need(st.pending?.receipt===d.input,'退件版本不符');st.pending=null;st.issues=[d.reason]}
  else if(e.type==='passed'){
   need(st.pending?.receipt===d.input&&st.pending.actor!==d.actor,'验收版本或独立身份异常');
   if(st.pending.headOnly){st.headProof={...st.pending,review:d,seal:e.hash}}else{st.passed.push({...st.pending,review:d,seal:e.hash,head:st.headProof||null});st.headProof=null;st.generation=e.seq;st.jobs={};st.makers=[]}st.pending=null;st.issues=[]
  }else if(e.type==='accepted'){need(stage==='approval'&&st.passed.at(-1).seal===d.input,'签收版本不符');st.passed.push({stage,files:{},review:d,seal:e.hash});st.generation=e.seq;st.issues=[]}
  else if(e.type==='released'){need(stage==='release'&&!st.released,'不可重复发布');st.released=d}
  else throw Error('未知事件 '+e.type)
 }
 st.events.push(e);st.last=e.hash;st.stage=current(st);st.working='work/'+st.stage+'-'+st.generation
}
export function append(st,type,data,detail){
 const e={seq:st.events.length+1,previous:st.last,at:new Date().toISOString(),type,stage:st.stage??'scope',data,detail};
 e.hash=sha(JSON.stringify(e));const f=safe(st.root,'ledger/'+String(e.seq).padStart(7,'0')+'.json',false);
 if(type==='revalidated')bindRecheck(st,data);
 const tmp=f+'.'+randomUUID()+'.tmp';put(tmp,e,true);fs.renameSync(tmp,f);apply(st,e);put(safe(st.root,'HEAD.json',false),{seq:e.seq,hash:e.hash});return e
}
export function blank(root){return {root,actors:Object.create(null),makers:[],events:[],issues:[],jobs:{},passed:[],stage:'scope',pending:null,last:'0'.repeat(64)}}
// Explicitly authorized v1.0 C008 fork only. A normal load still pins the entire current policy.
const priorV10={manual:'af788542b87df37e453672841d3cf44465db1cb44e25a2a635e875760e13de1a',engine:'c74e0d3dca090cf0dfb46c823a9cfb3e4ddd2134907c9a23ba2da4eb8a695dc2'};
const pinnedHead='d18938c4ea47b033f9e966b3df1ed8a08ceeb2092f079b6028e26a746b3fa601';
function guardFork(st,expected){
 const last=st.events.at(-1);
 need(expected===pinnedHead&&st.last===expected&&last?.hash===expected&&last.type==='checkedFail'&&last.stage==='candidate'&&last.data.issues[0].startsWith('modelToOriginal 对照失败'),'只接受已获授权的原始 G12 失败版本');
 need(st.cfg.manual===priorV10.manual&&st.cfg.engine===priorV10.engine&&!st.revalidation,'不匹配的旧版策略');
 need(st.stage==='candidate'&&!st.pending&&!st.headProof&&!st.released&&!Object.keys(st.jobs).length&&st.passed.length===12,'复验仅可从未提交的 G12 空闲状态开始');
 need(hashFile(safe(HOME,'lib/vision.mjs'))==='bcbf8d43113406369cbb5e1ecb2895e86a03258dd0bfd6d1e5c4554ffd3a6779','原视觉判据不一致')
}
function records(st){return st.passed.flatMap(r=>r.head?[r.head,r]:[r])}
function bindRecheck(st,d){
 guardFork(st,d.previousHead);
 const p=policy();
 for(const k of ['manual','engine'])need(st.cfg[k]===d.from[k]&&p[k]===d.to[k],'复验前后版本摘要不符');
 const doc=read(verifyFile(st.root,d.report)),active=records(st);
 need(doc.previousHead===st.last&&doc.results.length===active.length&&active.length===14,'复验必须覆盖原有 12 道关卡和两项头肩先验');
 for(const [i,r] of active.entries()){
  const q=doc.results[i];need(q.seal===r.seal&&q.input===r.receipt&&q.reviewer===r.review.actor&&q.actor===r.actor&&r.review.input===r.receipt&&r.review.actor!==r.actor&&q.reviewProof===r.review.proof.sha256,'复核凭据不符');
  need(Object.keys(q.replayed).length===Object.keys(r.files).length&&Object.entries(r.files).every(([key,v])=>v.sha256===q.replayed[key]),'新版重检摘要与冻结件不符 '+r.stage)
 }
 need(d.failure.length>=4&&d.regression.sha256==='892332f9d7b857c0d0bfe3fb57d04d3526b1e689daa4122c4e8d8128862ecd70','历史失败或回归报告缺失');
 checkForkProof(st.root,d)
}
function checkForkProof(root,d){
 for(const f of [d.report,d.regression,...d.failure])verifyFile(root,f)
}
export function loadV10ForRecheck(root,expected){
 need(path.dirname(root)===path.join(HOME,'runs')&&path.basename(root)==='_creating_C008_复验','仅可读取新版暂存副本以便复验');
 const st=readChain(root);guardFork(st,expected);verify(st);return st
}
export function* approvedInputs(st){
 const wanted=new Set(records(st).map(p=>p.receipt)),prior=blank(st.root);
 for(const e of st.events){
  if(wanted.has(e.hash)){
   need(e.type==='submitted'&&e.stage===prior.stage,'收据类型错误');
   yield {before:prior,receipt:e,approval:records(st).find(p=>p.receipt===e.hash)}
  }
  apply(prior,e)
 }
}
function readChain(root){
 const st=blank(root);const dir=safe(root,'ledger');const events=fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort();
 for(const name of events){
  const e=read(safe(dir,name));const {hash,...payload}=e;
  need(name===String(st.events.length+1).padStart(7,'0')+'.json'&&e.seq===st.events.length+1&&e.previous===st.last&&sha(JSON.stringify(payload))===hash,'事件断链或被改写 '+name);
  apply(st,e)
 }
 const h=read(safe(root,'HEAD.json'));need(st.cfg&&h.seq===events.length&&h.hash===st.last,'HEAD 与记录不一致，停止写入并核对备份');
 return st
}
export function load(root){
 const st=readChain(root);
 const p=policy();need(p.manual===st.cfg.manual&&p.engine===st.cfg.engine,'手册、执行代码或锁文件发生变化。请恢复该项目冻结版本，或用新版另开项目重新验证');
 return st
}
export function validActor(st,actor){
 cleanId(actor);need(Object.hasOwn(st.actors,actor),'此执行者未通过本项目理解核验，请先运行 read --by '+actor+' 和 qualify --by '+actor);
 return st.actors[actor]
}
export function getPass(st,id){
 const r=st.passed.find(x=>x.stage===id);need(r,'前序未冻结 '+id);return r
}
export function verify(st,{until=Infinity,pending=true,jobs=true}={}){
 const root=st.root;
 for(const r of Object.values(st.cfg.originals))verifyFile(root,r);
 for(const [i,p] of st.passed.entries()){
  if(i>=until)break;
  try{for(const f of Object.values(p.files))verifyFile(root,f);if(p.head){for(const f of Object.values(p.head.files))verifyFile(root,f);verifyFile(root,p.head.review.proof)}
   if(p.review?.proof)verifyFile(root,p.review.proof);
   for(const ref of Object.values(p.materials||{}))verifyFile(root,ref);
  }catch(e){throw Error('已冻结的 '+p.stage+' 失效，请退回该阶段或恢复原文件。'+e.message)}
 }
 if(jobs&&st.headProof){for(const f of Object.values(st.headProof.files))verifyFile(root,f);verifyFile(root,st.headProof.review.proof)}
 if(pending&&st.pending)for(const f of Object.values(st.pending.files))verifyFile(root,f);
 if(st.revalidation)checkForkProof(root,st.revalidation);
 for(const a of [...Object.values(st.legacyActors||{}),...Object.values(st.actors)])need(sha(JSON.stringify(read(safe(root,a.path))))===a.answers,'理解核验档案已更改 '+a.actor);
 if(jobs)for(const j of Object.values(st.jobs))for(const f of [...Object.values(j.refs),...j.raw?[j.raw]:[]])verifyFile(root,f);
 if(st.released)for(const f of Object.values(st.released.files))verifyFile(root,f)
}
export const frozen=(st,id,key)=>safe(st.root,getPass(st,id).files[key].path);
export const record=(st,id,key)=>read(frozen(st,id,key));
export const artwork=(st,key)=>safe(st.root,st.cfg.originals[key]?.path??st.cfg.originals.standing.path);
