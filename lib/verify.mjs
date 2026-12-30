import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {lookup,upstream,idRe,limits} from './contract.mjs';
import {need,safe,put,read,record,artwork,validActor,getPass,frozen,fileRef,textVal,hashFile,mkdir,copyIn} from './state.mjs';
import {compareImages,imageInfo} from './vision.mjs';
import {comparePixels,validateColors} from './material.mjs';
import {inspectAsset,verifyRuntimeMatch,verifyPsdPreview} from './assets.mjs';
import {checkArt,checkTrial} from './drawing.mjs';
import {verifyNeutral} from './native.mjs';
const list=(v,n=1)=>Array.isArray(v)&&v.length>=n;
const pair=v=>list(v,2)&&v.length===2&&v.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
function match(rows,ids){
 need(list(rows)&&rows.length===ids.length&&new Set(rows.map(a=>a.id)).size===ids.length&&rows.every(a=>ids.includes(a.id)),'物件集合与冻结台账不符')
}
function fields(v,keys,k=3){for(const key of keys.split(' '))need(textVal(v?.[key],k),'请补充 '+key+' 的实际内容')}
function plan(p){
 fields(p,'purpose dailyCamera device actionLimit hardestMotion');fields(p.tools,'psd image rig core',2);
 need(list(p.noChange,3)&&new Set(p.noChange).size>=3&&p.noChange.every(s=>textVal(s,3)),'缺少三处不同的禁改设计');
 need(list(p.regions,3)&&limits.every(x=>p.regions.some(r=>r.name===x)),'原画至少标 face、feature、cloth 三个局部区域');
 for(const {box} of p.regions)need(list(box,4)&&box.length===4&&box.every(Number.isFinite)&&box[0]>=0&&box[1]>=0&&box[2]>0&&box[3]>0&&box[0]+box[2]<=1.0000001&&box[1]+box[3]<=1.0000001,'区域应为归一化 x,y,w,h');
 need(list(p.anchors,3)&&p.anchors.every(a=>textVal(a.name,1)&&pair(a.xy))&&new Set(p.anchors.map(a=>String(a.xy))).size>=3,'地标需要三处不同的归一化坐标');
 need(list(p.pilots,3)&&p.pilots.length===3&&limits.every(x=>p.pilots.some(y=>y.type===x))&&new Set(p.pilots.map(x=>x.id?.toLowerCase())).size===3,'三组首件须有独立 ID');
 for(const x of p.pilots){need(idRe.test(x.id),'首件名称用字母开头的 ID');fields(x,'test expected rollback basis occlusion decision')}
}
export const needsHead=st=>['pilotPaint','paint'].includes(st.stage)&&!st.headProof;
export function requirement(st){
 const stage=lookup(st.stage);if(!needsHead(st))return stage;
 return {...stage,title:'先验头肩 · '+stage.title,checks:[],required:stage.required.filter(r=>r.key!=='painted').concat([{key:'head',kind:'json',description:'仅 head 组的逐件材质采用记录'}])}
}
export function validateStage(st,actor,freeze=false){
 validActor(st,actor);need(st.makers.includes(actor),'先用本人的身份运行 next 领取任务');need(!st.pending&&!['release','approval'].includes(st.stage),'当前不可重复提交或越过签收');
 const root=st.root,dir=safe(root,st.working),form=read(safe(dir,'submission.json')),stage=st.stage,r=requirement(st),headOnly=needsHead(st);
 const prior=st.headProof?.seal||st.passed.at(-1)?.seal||st.events[0].hash;
 need(form.stage===stage&&form.input===prior&&form.project===st.cfg.uuid&&form.headOnly===headOnly,'提交单不属于当前项目和上游版本，请读取 next 输出');
 fields(form,'approach differences',6);
 const files={},source={},details={},images={},metrics={},hashes=new Set(),json={},paths={},materials={};
 const dest='snapshots/'+stage+'-'+randomUUID();
 const link=(key,p)=>{
  const f=safe(dir,p);need(!Object.hasOwn(files,key),'重复的证据名 '+key);
  need(fs.statSync(f).isFile(),'证据不是文件 '+p);
  const ref=fileRef(root,f);files[key]=ref;source[key]=f;return f
 };
 const photo=(key,p)=>{const f=link(key,p),info=imageInfo(f);need(!info.empty,'空白图 '+p);images[key]=info;return f};
 const compare=(key,a,b,mode,regions=[],scans=mode==='structure'?cfg?.scans??[]:[])=>{
  const m=compareImages(a,b,{mode,regions,scans});metrics[key]=m;
  put(safe(root,st.working+'/reports/'+key+'.json',false),m);
  need(m.ok,key+' 对照失败。'+m.issues.join(' '));return m
 };
 const cfg=stage==='scope'?null:record(st,'scope','plan'),regions=cfg?.regions||[],pilots=cfg?.pilots.map(a=>a.id);
 for(const {key,kind}of r.required){
  const p=form.assets?.[key];need(textVal(p),'缺证据 '+key);
  if(stage==='candidate'&&key==='neutral')continue;
  need(!p.startsWith('reports/'),'reports 为程序专用目录');
  const f=paths[key]=link(key,p);
  if(key!=='rebuilt'&&key!=='reset')need(!hashes.has(files[key].sha256),'不同必备证据内容相同 '+key);
  hashes.add(files[key].sha256);
  if(kind==='json'){const j=json[key]=read(f);need(j&&typeof j==='object'&&Object.keys(j).length,'空记录 '+key)}
  else if(kind==='md'){const txt=fs.readFileSync(f,'utf8');need(textVal(txt,40)&&!/待填|\\bTODO\\b|□\\s*待核对/.test(txt),'说明须包含实际观察，不能留空模板 '+key)}
  else if(kind==='image'){
   const im=images[key]=imageInfo(f);need(!im.empty,'空白图 '+key);
   need(/\.(png|jpe?g)$/i.test(f),'图像只接受 PNG/JPEG '+key);
  }else{
   const info=inspectAsset(f,kind);details[key]=info;
   if(kind==='video')need(info.frames>=2,'缺连续帧 '+key);
   if(kind==='psd')need(info.layers>=2,'缺分层 '+key)
  }
 }
 const standing=artwork(st,'standing'),portrait=artwork(st,'portrait');
 const [base,light,paint]=upstream(stage);
 const basis=()=>record(st,base,'objects').items,all=()=>basis().map(x=>x.id);
 if(stage==='scope'){
  plan(json.plan);
  details.preparation=checkArt(json.art,link);
  const board=details.preparation.board;
  need(Math.abs(board.width/board.height-st.cfg.size.width/st.cfg.size.height)<.001,'绘制样张底图与原设全身画布比例不符');
  need(!Object.keys(files).some(k=>(k.startsWith('guide')||k.startsWith('drawing_'))&&files[k].sha256===files.flowGuide.sha256),'临时分色图不能复用结构图');
  // Same-image comparison only validates the original scan positions, never the study fit.
  compare('originalScanBaseline',standing,standing,'structure',json.plan.regions,json.plan.scans??[]);
 }else if(['flat','pilotBase'].includes(stage)){
  need(details.line.width===details.flat.width&&details.line.height===details.flat.height,'精线和平涂画布不同');
  const rows=json.objects.items;need(list(rows,3),'缺首件或物件记录');
  const ids=rows.map(x=>x.id);need(pilots.every(k=>ids.includes(k))&&new Set(ids.map(x=>x.toLowerCase())).size===ids.length,'三组首件必须全部登记，物件名不得重复');
  need(rows.some(o=>o.group==='head'&&o.material)&&rows.some(o=>o.group==='body'),'需要头肩材质和身体件');
  for(const x of rows){
   fields(x,'layer hidden flow',2);
   need(idRe.test(x.id)&&typeof x.material==='boolean'&&['head','body'].includes(x.group)&&list(x.origin,2)&&x.origin.length===2&&x.origin.every(v=>Number.isFinite(v)&&v>=0)&&Number.isFinite(x.scale)&&x.scale>0,'物件 ID、分组、原点、等比倍率或材质授权错误 '+x.id);
   const k='base_'+x.id;photo(k,x.path);const im=images[k];need(im.format==='png'&&im.background==='alpha','每件请以带透明留白的 PNG 提交 '+x.id);
   need(x.origin[0]+im.width/x.scale<=st.cfg.size.width+1&&x.origin[1]+im.height/x.scale<=st.cfg.size.height+1,'物件越出原画坐标 '+x.id)
  }
  if(stage==='pilotBase'){
   details.trial=checkTrial(json.trial,link,pilots);
   need(!Object.keys(files).some(k=>k.startsWith('trial')&&[files.aligned.sha256,files.hidden.sha256].includes(files[k].sha256)),'试摆不可复用首件组合或撤前件证据');
   compare('pilotStructure',standing,paths.aligned,'structure',regions);
   need(hashFile(standing)!==files.aligned.sha256,'请提交真实首件回装，不可直接复制原图');
  }
  if(stage==='flat'){
   need(rows.length>3,'不能以三个首件代替全身');
   need(images.flatView.background==='alpha','全身平涂应有透明背景');
   compare('flatStructure',standing,paths.flatView,'structure',regions);
   details.psdPreview=verifyPsdPreview(paths.flat,paths.flatView);
   for(const original of basisForPilot(st)){
    const {id}=original,updated=rows.find(row=>row.id===id);
    compare('fromPilot_'+id,frozen(st,'pilotBase','base_'+id),source['base_'+id],'alpha');
    const ref=imageInfo(frozen(st,'pilotBase','base_'+id)),cur=images['base_'+id];
    const delta=[original.origin[0]-updated.origin[0],original.origin[1]-updated.origin[1],ref.width/original.scale-cur.width/updated.scale,ref.height/original.scale-cur.height/updated.scale];
    need(delta.every(v=>Math.abs(v)<=1),'首件原位范围偏移超过一个设计像素，请回查 '+id)
   }
   need(Math.abs(details.flat.width/details.flat.height-st.cfg.size.width/st.cfg.size.height)<.001,'正式画布宽高比不一致');
  }
 }else if(['pilotLight','light'].includes(stage)){
  const rows=json.shadows.items;const byId=new Map(basis().map(x=>[x.id,x]));match(rows,all());let n=0;
  for(const item of rows){
   const id=item.id;fields(item,'self');need(Array.isArray(item.casts),'缺投影列表 '+id);
   for(const c of item.casts){need(c.source!==id&&byId.has(c.source),'投影来源不存在或投向自身 '+id);fields(c,'disappear');n++}
   comparePixels(frozen(st,base,'base_'+id),link('shade_'+id,item.path),link('mask_'+id,item.mask),null,byId.get(id).material);
  }
  need(n,'至少说明一个跨件投影的来源和消失条件');
  if(stage==='light')compare('flatToLight',frozen(st,'flat','flatView'),paths.complete,'alpha',regions);
 }else if(['pilotPaint','paint'].includes(stage)){
  const rows=json[headOnly?'head':'painted'].items;
  details.pixels=validateColors(st,rows,link,headOnly);
  for(const job of Object.values(st.jobs)){
   need(job.raw,'任务尚未收件 '+job.id);
   for(const [k,f]of Object.entries({...job.refs,raw:job.raw}))materials[job.id+'_'+k]=f
  }
  compare('portrait',portrait,paths.portrait,'portrait',st.cfg.originals.portrait?[]:regions.filter(x=>x.name==='face'));
  need(hashFile(portrait)!==files.portrait.sha256,'不能直接交回原设文件充当回装图');
  if(!headOnly)need(files.portrait.sha256===st.headProof.files.portrait.sha256,'头肩回装与通过的版本不一致');
 }else if(stage==='pilotRun'){
  match(json.results.items,pilots);
  const accepted=getPass(st,'pilotPaint');
  details.staticInputs={};
  for(const row of json.results.items){
   const src=accepted.files['result_'+row.id];
   need(src&&row.staticSha256===src.sha256,'静态首件与 G03 已复核版本不符 '+row.id);
   const input='static_'+row.id;
   link(input,'static/'+row.id+'.png');
   need(files[input].sha256===src.sha256,'G03 静态来源副本已变化 '+row.id);
   fields(row,'mapping',6);
   const key='first_'+row.id;
   photo(key,row.firstView);
   need(!hashes.has(files[key].sha256)&&!pilots.some(id=>files[key].sha256===accepted.files['result_'+id].sha256),'首帧对照不可复用静态原件或其他首件 '+row.id);
   hashes.add(files[key].sha256);
   details.staticInputs[row.id]={source:src,seal:accepted.seal,mapping:row.mapping};
  }
  for(const row of json.results.items){fields(row,'input reset finding');need(Number.isInteger(row.frame)&&row.frame>=0,'问题帧必须从 0 开始');const which={face:'eye',feature:'feature',cloth:'cloth'}[cfg.pilots.find(x=>x.id===row.id).type];need(row.frame<details[which+'Replay'].frames,'指定的帧超出该首件回放')}
 }else if(stage==='handoff'){
  match(json.clean.items,all());
  const f=getPass(st,'flat').details.flat;need(f.width===details.paintPSD.width&&f.height===details.paintPSD.height,'静态与平涂画布不一致');
  for(const item of json.clean.items){fields(item,'finding',5);photo('solo_'+item.id,item.solo);photo('group_'+item.id,item.group);compare('solo_'+item.id,frozen(st,paint,'result_'+item.id),source['solo_'+item.id],'alpha')}
  details.psdPreview=verifyPsdPreview(paths.paintPSD,paths.staticView);
  compare('staticAlpha',frozen(st,'flat','flatView'),paths.staticView,'alpha',regions);
  compare('staticOriginal',standing,paths.staticView,'structure',regions);
  compare('staticReset',paths.staticView,paths.reset,'neutral',regions);
 }else if(stage==='minimum'){
  match(json.mapping.items,all());for(const m of json.mapping.items){fields(m,'reason');need(Array.isArray(m.motion)&&m.motion.every(x=>textVal(x,1)),'映射格式错误')}
  need(json.mapping.items.some(x=>x.motion.length),'没有运动件映射')
 }else if(stage==='space'){
  const p=json.projection;need(p.camera&&Object.keys(p.camera).length&&list(p.surfaces)&&list(p.heldOut)&&list(p.errors)&&p.errors.every(x=>Number.isFinite(x)&&x>=0),'缺相机、支撑面、留出角或实测误差');
 }else if(stage==='motion'){
  const t=json.tests;need(list(json.trace,2)&&json.trace.length===t.frames&&[t.flips,t.collapsed,t.visibleErrors].every(x=>x===0),'轨迹计数不符或仍有运动错误');
  need(json.trace.length<=20000&&json.trace.every(p=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.values(p).every(Number.isFinite)),'轨迹每帧应为参数到数值的对象，最多 20000 帧');
  const poses=json.trace.map(p=>JSON.stringify(Object.entries(p).filter(([k,v])=>!k.startsWith('_')&&v!==0).sort()));
  need(new Set(poses).size>=2,'轨迹必须含不同的有效姿势');
  fields(t,'reset limits');need(Object.keys(json.rig).length>=2,'缺少可再制的绑定数据');
 }else if(stage==='candidate'){
  fields(json.experience,'subject baseline oneChange evidence adoptWhen exception rollback nextTest',4);
  fields(json.rebuild,'sourceRoot isolatedRoot command core referenceFrame caveats',2);need(['tested','partial','untested'].includes(json.rebuild.deviceTest),'须明示实测范围');
  need(path.resolve(json.rebuild.sourceRoot).toLowerCase()!==path.resolve(json.rebuild.isolatedRoot).toLowerCase(),'必须指明两个隔离目录');
  const motion=getPass(st,'motion');
  need(details.source.entries.some(f=>f.sha256===motion.files.rig.sha256&&details.source.bindings.includes(f.path)),'再制压缩包没有本轮绑定数据');
  need(details.runtime.modelSha256===motion.files.model.sha256,'运行包的模型与已测版本不符');
  details.isolation=verifyRuntimeMatch(paths.runtime,paths.rebuilt);
  const frame=safe(dir,'reports/neutral.png',false);mkdir(path.dirname(frame));
  details.core=verifyNeutral(paths.runtime,details.runtime,record(st,'motion','trace'),st.cfg.size,frame);
  paths.neutral=photo('neutral','reports/neutral.png');const nativeRecord=read(link('coreReport','reports/neutral.png.native.json'));
  for(const name of ['black','white','matte']){
   const key='neutral'+name[0].toUpperCase()+name.slice(1);
   photo(key,'reports/neutral.png.'+name+'.png');
   need(files[key].sha256===nativeRecord[name+'Sha256'],'实模底图与 Core 记录不符 '+name)
  }
  need(files.neutral.sha256===nativeRecord.neutralSha256,'透明帧与 Core 记录不符');
  compare('modelToOriginal',standing,frame,'structure',regions);
  compare('modelToStatic',frozen(st,'handoff','staticView'),frame,'neutral',regions);
 }
 for(const [key,info] of Object.entries(metrics)){
  if(info.warnings?.length)(details.warnings??=[]).push(...info.warnings.map(w=>key+' '+w))
 }
 for(const key of Object.keys(metrics))link('comparison_'+key,'reports/'+key+'.json');
 link('submission','submission.json');
 const actorTasks=Object.values(st.jobs).map(j=>j.actor);
 const result={actor,stage,prior,headOnly,materials,producers:[...new Set([actor,...st.makers,...actorTasks,...(st.headProof?.producers||[])])],files,details,metrics:Object.keys(metrics),approach:form.approach,differences:form.differences};
 if(freeze){
  const seen=new Map();
  for(const [k,value]of Object.entries(files)){
   const src=source[k],p=dest+'/'+path.relative(dir,src).split(path.sep).join('/');
   if(!seen.has(p))seen.set(p,copyIn(root,src,p,value.sha256));
   need(seen.get(p).sha256===value.sha256,'重名证据 '+p);files[k]=seen.get(p)
  }
 }
 return result
}
const basisForPilot=st=>record(st,'pilotBase','objects').items.filter(x=>record(st,'scope','plan').pilots.some(y=>y.id===x.id))
