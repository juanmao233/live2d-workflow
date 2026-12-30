import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {MANUAL,brief,lookup,stages,checks,draft,upstream} from './contract.mjs';
import {put,read,need,append,safe,fileRef,copyIn,record,hashFile,verifyFile,mkdir,getPass,validActor,textVal,cleanId,sha} from './state.mjs';
import {excerpts} from './learning.mjs';
import {requirement,needsHead,validateStage} from './verify.mjs';
import {artTemplate,trialTemplate} from './drawing.mjs';
import {renderReport} from '../ui/report.mjs';
const idx=x=>stages.findIndex(s=>s.id===x);
export const phase=st=>st.released?'已发布':st.stage==='release'?'已签收，待发布':st.stage==='approval'?'待创作者审片':!Object.keys(st.actors).length?'等待读册与理解核验':st.pending?'等待独立复核':st.issues.length?'需返修':st.stage==='scope'&&!st.makers.length?'读册核验已通过，等待开启制作目标':needsHead(st)?'头肩先验':'制作中';
export function stateInfo(st){
 const proof=st.passed.at(-1),d=st.stage==='release'?null:requirement(st);
 const members=Object.keys(st.actors),maker=st.makers.at(-1)||st.passed.at(-1)?.actor||members[0]||'Maker',reviewer=st.pending&&members.find(name=>!st.pending.producers.some(id=>id.toLowerCase()===name.toLowerCase()));
 return {project:st.cfg.name,projectId:st.cfg.uuid,root:st.root,phase:phase(st),current:st.stage,headOnly:needsHead(st),task:d?.title,description:d?.description,
 snapshot:st.pending?.receipt,ready:st.passed.map(x=>x.stage),openIssues:st.issues,
 next:st.released?'交付已锁定':st.stage==='release'?'node run.mjs release':st.stage==='approval'?'创作者审片后决定是否采用':!Object.keys(st.actors).length?'node run.mjs read --by Maker':st.pending?(reviewer?'node run.mjs review-packet --by '+reviewer:'node run.mjs read --by '+(members.includes('Reviewer')?'IndependentReviewer':'Reviewer')):'node run.mjs next --by '+maker,
 qualified:members,
 candidate:st.stage==='approval'||st.stage==='release'?st.passed.find(x=>x.stage==='candidate')?.seal:undefined,
 files:st.stage==='release'?st.released?.files:undefined,version:st.events.length,latest:proof?.seal}
}
export function report(st){
 const inf=stateInfo(st);
 const imgs=Object.entries(st.cfg.originals).map(([role,f])=>({role,label:role==='standing'?'原始立绘':'确认头像',src:f.path}));
 const slots={guideBody:['素体对位','other'],guideFace:['正脸校对','other'],guideBoard:['整身基准','other'],guideOverlay:['回装核对','other'],flowGuide:['首件分组','other'],trialSolo:['试件独显','other'],trial_home:['原位','other'],trial_positive:['正摆','other'],trial_negative:['反摆','other'],trial_restored:['复位重开','other'],flatView:['平涂回装','flat'],staticView:['静态精修','paint'],neutral:['实模回正','neutral'],portrait:['头肩回装','portrait'],aligned:['结构比较','other'],comparison:['三栏同位图','other']};
 const hide=k=>/^(base_|shade_|solo_|group_|result_|mask_|comparison_)/.test(k);
 const views=stages.map(s=>{
  const current=st.stage===s.id,active=current?requirement(st):s,rec=st.passed.find(r=>r.stage===s.id)||(current?(st.pending||st.headProof):null);
  const evidence=[];
  if(s.id==='scope')for(const a of Object.values(st.actors))evidence.push({key:'knowledge_'+a.actor,label:a.actor+' · 读册核验与角色判断',href:a.path});
  for(const [k,v]of Object.entries(rec?.files||{})){
   const field=s.required.find(f=>f.key===k);
   if(!hide(k))evidence.push({key:k,label:field?.description||({neutralBlack:'实模黑底',neutralWhite:'实模白底',neutralMatte:'实模原浅底',coreReport:'Core 验证与四帧摘要'})[k]||k,href:v.path});
   if(slots[k])imgs.push({label:s.title+' · '+slots[k][0],src:v.path,role:slots[k][1]})
  }
  if(rec?.review?.proof)evidence.push({key:'review',label:'实际复核记录',href:rec.review.proof.path});
  if(rec?.head?.review)evidence.push({key:'head',label:'头肩先验',href:rec.head.review.proof.path});
  const status=current?(st.pending||s.id==='approval'?'review':st.issues.length?'blocked':'active'):rec?'passed':'pending';
  return {...active,status,checks:s.checks.map(c=>({...c,ok:status==='passed',finding:rec?.review?.checks?.[c.id]?.finding})),evidence,notes:[...(s.id==='scope'?Object.values(st.actors).flatMap(a=>[a.actor+' · 情境题 10/10　能力边界 '+a.application.capabilityLimits,'禁改范围 '+a.application.identity,'特征件 '+a.application.feature,'跨关节衣料 '+a.application.cloth,'走样反例 '+a.application.failureExample]):[]),rec?.approach,rec?.differences,rec?.review?.observation,rec?.review?.reason,...current?st.issues:[]].filter(Boolean)}
 });
 const links=[{label:'工序操作说明',href:'../../manual/自动验收操作.md'},{label:'三道工序速查',href:'../../manual/00_三道工序制作与验收.html'},{label:'制作总册',href:'../../manual/02_三道工序制作手册.md'},{label:'验收记录 CSV',href:'验收进度.csv'},{label:'当前任务',href:'当前任务.md'}];
 if(st.revalidation)links.push({label:'旧版失败与前序复验证据',href:st.revalidation.report.path});
 if(st.released)for(const [k,r] of Object.entries(st.released.files))links.unshift({label:'发布 · '+k,href:r.path});
 const data={...inf,version:'V57 · 1.2.0-rc.2 / '+String(st.events.length),now:new Date().toISOString(),command:inf.next,summary:inf.phase.includes('等待开启')?'核对下方立项中的角色判断与工具缺口。创作者开启目标后，制作方再领取任务。':inf.description||inf.phase,issues:st.issues,stages:views,images:imgs,links,history:st.events.map(e=>({time:e.at,stage:e.stage,event:({init:'锁定原画',opened:'领取任务',qualified:'读册核验',issued:'材质派发',received:'材质收件',rejectedJob:'样本退回',checkedFail:'检查失败',revalidated:'新版复验',submitted:'已提交',rejected:'退回',passed:'复核通过',rollback:'返工',accepted:'签收',released:'发布'})[e.type],detail:e.detail}))};
 const rows=views.flatMap(v=>v.checks.map(c=>[c.id,v.title,c.label,c.ok?'通过':'未通过',c.finding||'',st.passed.find(p=>p.stage===v.id)?.review?.proof?.path||''])).sort((a,b)=>a[0].localeCompare(b[0]));
 const esc=v=>'"'+String(v).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
 put(safe(st.root,'验收进度.csv',false),'\uFEFF'+[['编号','工序','检查项','状态','结论','证据'],...rows].map(x=>x.map(esc).join(',')).join('\r\n'));
 put(safe(st.root,'当前任务.md',false),'# '+inf.project+' · '+inf.phase+'\n\n'+(inf.task||'正式交接')+'\n\n'+(inf.description||'')+'\n\n下一步 `'+inf.next+'`\n\n'+st.issues.join('\n\n')+'\n\n'+(inf.candidate?'候选摘要 `'+inf.candidate+'`\n\n':'')+'此文件由程序重建。所有变化以 ledger 和已冻结文件为准。');
 put(safe(st.root,'审片.html',false),renderReport(data));
}
export function task(st,actor){
 validActor(st,actor);need(!st.pending&&!['approval','release'].includes(st.stage),'该阶段不开放生产。请查看 status');
 const s=requirement(st),stage=st.stage,headOnly=needsHead(st),root=st.root;
 if(!st.makers.includes(actor))append(st,'opened',{actor},actor+' 领取 '+s.title+'，本次列为制作方');
 const dir=safe(root,st.working,false);mkdir(dir);
 const writeNew=(key,value)=>{const f=safe(dir,key,false);if(!fs.existsSync(f))put(f,value,true)};
 const prior=st.headProof?.seal||st.passed.at(-1)?.seal||st.events[0].hash;
 const samples=stage==='scope'?[]:record(st,'scope','plan').pilots.map(x=>x.id);
 const base=upstream(stage)[0],objs=st.passed.find(p=>p.stage===base)?record(st,base,'objects').items:[];
 const ids=objs.map(r=>r.id);
 const guide=draft(lookup(stage),ids,samples);
 if(stage==='scope')guide.files.art=artTemplate();
 if(stage==='pilotBase')guide.files.trial=trialTemplate();
 if(stage==='pilotRun'){
  const accepted=getPass(st,'pilotPaint');
  for(const row of guide.files.results.items){
   const ref=accepted.files['result_'+row.id],dst='static/'+row.id+'.png';
   if(!fs.existsSync(safe(dir,dst,false)))copyIn(dir,verifyFile(root,ref),dst,ref.sha256);
   row.staticSha256=ref.sha256;
  }
 }
 if(headOnly){
  guide.assets.head='head.json';delete guide.assets.painted;
  guide.files.head={items:guide.files.painted.items.filter(r=>objs.find(x=>x.id===r.id).group==='head')};delete guide.files.painted
 }else if(st.headProof){
  const approved=read(safe(root,st.headProof.files.head.path));
  guide.files.painted.items=guide.files.painted.items.map(y=>approved.items.find(x=>x.id===y.id)||y);
 }
 if(stage==='candidate')guide.assets.neutral='reports/neutral.png';
 const form={project:st.cfg.uuid,stage,input:prior,headOnly,approach:'',differences:'',assets:guide.assets};
 const formFile=safe(dir,'submission.json',false);
 if(st.headProof&&fs.existsSync(formFile)&&read(formFile).headOnly)put(formFile,form);
 else writeNew('submission.json',form);
 if(stage==='scope')writeNew('任务书原表.md',fs.readFileSync(path.join(MANUAL,brief),'utf8'));
 for(const [k,v]of Object.entries(guide.files))writeNew(k+'.json',v);
 const input={project:st.cfg.uuid,stage,headOnly,previous:prior,originals:st.cfg.originals,upstream:st.passed.map(p=>({stage:p.stage,seal:p.seal,files:p.files})),headProof:st.headProof?.seal,required:s.required,checks:reviewChecks(st)};
 put(safe(dir,'inputs.json',false),input);
 const notes=['# '+s.title,s.description,...localChecks(st).map(c=>'独立复核 · '+c.label+'（'+c.allowed[0]+'）'),'所有相对证据路径从本任务目录计。上游路径从运行项目根目录计。只读 inputs.json，填写 submission.json 的说明和实际证据路径。',...s.required.map(f=>'- '+f.key+' · '+f.kind+' · '+f.description),...s.checks.map(f=>'- '+f.id+' · '+f.label+'　可用依据 '+f.allowed.join('、')),...st.issues,excerpts(s.id)];
 put(safe(dir,'任务.md',false),notes.join('\n\n'));
 return {...stateInfo(st),directory:dir,form:'submission.json',instructions:'读 任务.md 与 inputs.json，完成实件后 check，再 submit。详细字段见随包 manual/自动验收操作.md。',required:s.required,checks:s.checks,issues:st.issues,materials:st.jobs}
}
export function checkSubmit(st,actor,submit){
 validActor(st,actor);let output;
 try{output=validateStage(st,actor,submit)}
 catch(e){if(!st.pending&&!['approval','release'].includes(st.stage))append(st,'checkedFail',{actor,issues:[e.message]},e.message.slice(0,220));throw e}
 if(submit)append(st,'submitted',output,actor+' 提交 '+(output.headOnly?'头肩验收':'阶段验收')+'，证据 '+Object.keys(output.files).length+' 项');
 return {checked:true,submitted:submit,receipt:st.pending?.receipt,validatedFiles:Object.keys(output.files).length,metrics:output.metrics,review:submit?'交由已读册的独立复核者执行 review-packet':undefined}
}
// Supplementary evidence belongs to this review, not to the 45 full-project check numbers.
function localChecks(st){
 const rows={
  scope:[['prepBody','素体、关节与站姿','guideBody'],['prepFace','正脸与原设','guideFace'],['prepFit','裁框、两个以上地标及回装误差','guideOverlay'],['prepFlow','可见线条、推定遮挡与人工裁定','flowGuide']],
  pilotBase:[['solo','单件是否完整','trialSolo'],['reveal','撤前件后遮挡底是否连贯','hidden'],['positive','一个方向的干涉','trial_positive'],['negative','反方向的露底','trial_negative'],['restored','复位重开及返修结论','trial_restored']]
 };
 if(st.stage==='pilotPaint'&&!needsHead(st))rows.pilotPaint=record(st,'scope','plan').pilots.map(x=>['static_'+x.id,x.id+' 静态轮廓、承接和采用范围','result_'+x.id]);
 if(st.stage==='pilotRun')rows.pilotRun=record(st,'scope','plan').pilots.map(x=>['first_'+x.id,x.id+' 与静态母件的首帧、动作和复位核对','first_'+x.id]);
 return (rows[st.stage]||[]).map(([id,label,key])=>({id,label,allowed:[key]}));
}
const reviewChecks=st=>[...requirement(st).checks,...localChecks(st)];
function proofFile(st,actor){
 const pending=st.pending;validActor(st,actor);need(pending,'当前没有待复核的提交');
 need(!pending.producers.some(x=>x.toLowerCase()===actor.toLowerCase()),'制作人不能自审。请使用另一位已读册的复核者');
 return safe(st.root,'review/'+pending.receipt+'_'+actor+'.json',false)
}
export function reviewPacket(st,actor){
 const file=proofFile(st,actor),p=st.pending;
 const checks=Object.fromEntries(reviewChecks(st).map(k=>[k.id,{label:k.label,allowed:k.allowed,result:'PENDING',proof:'',finding:''}]));
 const r={project:st.cfg.uuid,actor,stage:st.stage,receipt:p.receipt,decision:'PENDING',observation:'',visual:'',returnTo:st.stage,checks};
 if(!fs.existsSync(file))put(file,r,true);
 const dossier={...r,details:p.details,baseline:st.cfg.originals,prior:p.prior,claims:{approach:p.approach,differences:p.differences},files:p.files,materialInputs:p.materials,metrics:p.metrics,readOnly:'实际打开文件。未看、缺项或拿不准不得签收。REJECT 可直接退回，PASS 须每项写明观察与文件键。'};
 put(file+'.dossier.json',dossier);
 return {file,dossier:file+'.dossier.json',stage:p.stage,receipt:p.receipt,decisionPath:st.cfg.authority?path.join(st.cfg.authority,st.cfg.uuid,p.receipt+'.json'):file,checks}
}
function protectedDecision(st,token,local){
 if(!st.cfg.authority)return local;
 const src=safe(st.cfg.authority,st.cfg.uuid+'/'+token+'.json');return read(src)
}
export function review(st,actor){
 const file=proofFile(st,actor),p=st.pending;
 const r=protectedDecision(st,p.receipt,read(file));
 need(r.project===st.cfg.uuid&&r.actor===actor&&r.receipt===p.receipt&&r.stage===st.stage,'提交摘要、身份或项目不符');
 need(textVal(r.observation,8)&&textVal(r.visual,8),'复核者需分别写实际工程观察与视觉结论');
 need(['PASS','REJECT'].includes(r.decision),'复核决定须为 PASS 或 REJECT');
 const findings=new Set();
 if(r.decision==='PASS')for(const c of reviewChecks(st)){
  const item=r.checks?.[c.id];
  need(item?.result==='PASS'&&item.label===c.label&&textVal(item.finding,6)&&Object.hasOwn(p.files,item.proof)&&c.allowed.includes(item.proof),'第 '+c.id+' 项缺少有效结论或对应冻结证据键，可选 '+c.allowed.join('、'));
  need(!findings.has(item.finding.trim()),'第 '+c.id+' 项重复使用其他检查的结论');findings.add(item.finding.trim())
 }
 const target=r.returnTo||st.stage;
 if(r.decision==='REJECT')need(idx(target)>=0&&idx(target)<=idx(st.stage),'退回目标超出范围');
 const ref='review/frozen/'+randomUUID()+'.json';put(safe(st.root,ref,false),r,true);
 const d={input:p.receipt,actor,observation:r.observation,visual:r.visual,checks:r.checks,reason:r.observation+' / '+r.visual,proof:fileRef(st.root,safe(st.root,ref))};
 if(r.decision==='PASS')append(st,'passed',d,actor+' 通过 '+(p.headOnly?'头肩':'本阶段')+'，'+r.visual.slice(0,100));
 else{
  append(st,'rejected',d,actor+' 退回。'+d.reason);
  if(target!==st.stage)rollback(st,actor,target,d.reason)
 }
 return stateInfo(st)
}
export function rollback(st,actor,to,why){
 validActor(st,actor);need(!st.released&&idx(to)>=0&&idx(to)<=st.passed.length&&to!=='approval'&&textVal(why,6),'请选择当前或之前的制作阶段并说明退回原因。已发布版本只读');
 append(st,'rollback',{actor,to,reason:why},'退回 '+to+'。'+why);return stateInfo(st)
}
export function accept(st,owner,token,reason){
 need(st.stage==='approval','需先提交且通过所有候选验收');
 const can=getPass(st,'candidate');
 const r=protectedDecision(st,can.seal,{actor:owner,receipt:token,project:st.cfg.uuid,reason,decision:'ACCEPT'});
 cleanId(r.actor);need(!Object.keys(st.actors).some(a=>a.toLowerCase()===r.actor.toLowerCase()),'签收须由独立创作者作出');
 need(r.project===st.cfg.uuid&&r.decision==='ACCEPT'&&r.receipt===can.seal&&textVal(r.reason,5),'请明确本次候选摘要和采用理由');
 append(st,'accepted',{actor:r.actor,input:can.seal,reason:r.reason,sha256:can.files.runtime.sha256},'创作者 '+r.actor+' 采用此候选。'+r.reason);
 return stateInfo(st)
}
export function release(st){
 need(st.stage==='release'&&!st.released,'只有尚未发布且创作者已签收的项目可以发布');
 const files={},can=getPass(st,'candidate'),dest='release/'+can.seal.slice(0,12)+'-'+randomUUID().slice(0,8);
 for(const [stage,key,name]of [['candidate','runtime','VTS.zip'],['candidate','source','Source.zip'],['candidate','show','Playback.mp4'],['candidate','neutral','Neutral.png'],['candidate','recipe','复建.md'],['candidate','device','实机范围.md'],['candidate','visual','视觉复核.md'],['candidate','experience','经验与例外.json'],['flat','line','精线.psd'],['flat','flat','平涂.psd'],['handoff','paintPSD','精修.psd']]){
  const v=getPass(st,stage).files[key];files[key]=copyIn(st.root,verifyFile(st.root,v),dest+'/'+name,v.sha256)
 }
 const index=safe(st.root,dest+'/manifest.json',false);
 put(index,{project:st.cfg.uuid,accepted:getPass(st,'approval').review,records:st.passed.map(x=>({stage:x.stage,seal:x.seal})),files},true);files.manifest=fileRef(st.root,index);
 append(st,'released',{dest,files},'发布到独立目录，未安装到 VTube Studio');return stateInfo(st)
}
