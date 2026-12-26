// Fixed renderer only. The verifier never executes a script supplied by the model producer.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import {recoverNeutral} from './matte.mjs';
import {need,read,put,HOME,hashFile,sha} from './state.mjs';
const env=process.env;
const player=path.join(HOME,'tools/CorePlayer.cs');
const variables={core:'L2D_CORE',egl:'L2D_ANGLE',gles:'L2D_ANGLE',ffmpeg:'L2D_FFMPEG',csc:'L2D_CSC'};
function paths(){
 const a=env.L2D_ANGLE;
 const csc=env.L2D_CSC||(env.WINDIR&&path.join(env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'));
 return {core:env.L2D_CORE||'',egl:a?path.join(a,'libEGL.dll'):'',gles:a?path.join(a,'libGLESv2.dll'):'',
  ffmpeg:env.L2D_FFMPEG||'',csc:csc||''}
}
function diagnose(k,file){
 const detail={variable:variables[k],path:file,ok:false};
 try{
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('实模复核需要 Windows x64 和 64 位 Node.js');
  if(!file)throw Error('未设置');
  if(!/^[A-Za-z]:[\\/]/.test(file)||/["\x00-\x1f\u0085\u2028\u2029]/.test(file))throw Error('请提供本地盘符开头的完整路径，不带引号');
  if(!fs.statSync(file,{throwIfNoEntry:false})?.isFile())throw Error('找不到文件');
  if(k==='core'){
   // Keep the same pinned Core build as the native verifier.
   const pin=fs.readFileSync(player,'utf8').match(/const string expectedCore="([a-f0-9]{64})";/);
   if(!pin)throw Error('CorePlayer.cs 中找不到受测版本摘要');
   detail.expectedSha256=pin[1];
   detail.sha256=hashFile(file);
   if(detail.sha256!==detail.expectedSha256)throw Error('Core 与受测版本不一致，详见 docs/runtime.md');
  }
  detail.ok=true
 }catch(e){detail.reason=e.message}
 return detail
}
export function nativeDoctor(){return Object.fromEntries(Object.entries(paths()).map(([k,file])=>[k,diagnose(k,file)]))}
function execute(f,args,dir,ffmpeg){
 const result=spawnSync(f,args,{cwd:dir,windowsHide:true,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024,env:{...env,TMP:dir,TEMP:dir,L2D_FFMPEG:ffmpeg}});
 need(result.status===0,'本地实模复核失败 '+(result.error?.message||result.stderr||result.stdout||'超时').slice(-1400))
}
function compile(tmp){
 const p=paths();
 for(const [k,v]of Object.entries(nativeDoctor()))need(v.ok,'运行依赖不可用 '+k+' '+v.variable+' '+v.reason);
 // DllImport needs compile-time constants. Only fill the three verbatim string literals.
 const placeholders=new Set();
 const c=fs.readFileSync(player,'utf8').replace(/@"@@(core|egl|gles)@@"/g,(_,key)=>{
  placeholders.add(key);
  return '@"'+p[key]+'"'
 });
 need(placeholders.size===3,'找不到完整的 CorePlayer.cs 路径占位符');
 const exe=path.join(tmp,'Verify.exe');put(path.join(tmp,'Core.cs'),c,true);
 execute(p.csc,['/nologo','/optimize+','/platform:x64','/codepage:65001','/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/out:'+exe,'Core.cs'],tmp,p.ffmpeg);
 return exe
}
function readBundle(zipFile,tmp){
 let total=0;
 const files=unzipSync(fs.readFileSync(zipFile),{filter:f=>{
  if(!/\.(?:model3\.json|moc3|png)$/i.test(f.name))return false;
  total+=f.originalSize;need(total<=512*1024*1024&&f.originalSize<=128*1024*1024,'运行模型体积超出复核限制');return true;
 }});
 const model=Object.keys(files).filter(x=>x.endsWith('.model3.json'));need(model.length===1,'预期一个模型描述');
 const doc=JSON.parse(Buffer.from(files[model[0]]).toString('utf8').replace(/^\uFEFF/,'')),ref=doc.FileReferences;
 const copy=(name,target)=>{
   const key=path.posix.join(path.posix.dirname(model[0]),name.replaceAll('\\','/'));need(Object.hasOwn(files,key),'模型缺少 '+key);
   const f=path.join(tmp,target);fs.writeFileSync(f,files[key],{flag:'wx'});return f
 };
 return {moc:copy(ref.Moc,'runtime.moc3'),tex:ref.Textures.map((x,i)=>copy(x,i+'.png'))}
}
// zipFile must have passed inspectAsset(..., 'vtszip') in the same private snapshot.
export function verifyNeutral(zipFile,expected,trace,design,output){
 need(hashFile(zipFile)===expected.sha256,'待复核 ZIP 已变更');
 need(Array.isArray(trace)&&trace.length>=2&&trace.length<=20000,'输入轨迹必须包含 2–20000 帧');
 const driven=new Set();
 const mapped=trace.map(p=>{
  need(p&&typeof p==='object'&&!Array.isArray(p)&&Object.values(p).every(Number.isFinite),'非法轨迹帧');
  const pairs=Object.entries(p).filter(([k])=>!k.startsWith('_'));for(const [k,v]of pairs)if(v!==0)driven.add(k);return Object.fromEntries(pairs)
 });
 need(driven.size>0,'轨迹没有有效运动');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'L2D-review-'));
 try{
  const exe=compile(tmp),model=readBundle(zipFile,tmp);
  need(hashFile(model.moc)===expected.modelSha256,'模型摘要与运行包不一致');
  const base=Math.max(design.width,design.height),factor=Math.min(1,3072/base);
  function render(name,bg,poses){
   const input={...model,poses:path.join(tmp,name+'-poses.json'),prefix:path.join(tmp,name),
    width:Math.round(design.width*factor),height:Math.round(design.height*factor),bg,
    ssaa:2,fps:30,frames:[0],summary:true,show:[],hide:[],anchors:[],video:false};
   put(input.poses,poses,true);put(input.prefix+'.request.json',input,true);
   execute(exe,[name+'.request.json'],tmp,paths().ffmpeg);
   const r=read(input.prefix+'.json'),c=r.camera;
   need(r.ok&&r.consistent&&r.initialized&&r.revived&&r.sha256===expected.modelSha256&&r.frames===poses.length,'Core 复核失败 '+name);
   need(c&&c.width===input.width&&c.height===input.height&&c.fps===input.fps&&c.ssaa===input.ssaa&&c.background===bg,'Core 复核机位或底色异常 '+name);
   const valid=new Set(r.ranges.map(v=>v.id));need([...driven].every(k=>valid.has(k)),'轨迹中包含实模没有的参数');
   need(r.health.badFrames===0&&r.health.peakFlips===0&&r.health.peakCollapsed===0&&r.restCollapsed===0,'Core 检出翻转或塌缩 '+name);
   const p=input.prefix+'_00000.png';need(fs.existsSync(p),'未渲染出默认帧 '+name);
   return {report:r,bytes:fs.readFileSync(p)}
  }
  // Preserve the complete fixed-background trajectory and its original frame count.
  const {report:r,bytes:matte}=render('eval','f7f3ef',[{},...mapped]);
  const black=render('black','000000',[{}]),white=render('white','ffffff',[{}]);
  for(const {report:q} of [black,white]){
   need(q.coreSha256===r.coreSha256&&q.meshCount===r.meshCount&&q.vertices===r.vertices&&
    JSON.stringify(q.canvas)===JSON.stringify(r.canvas)&&JSON.stringify(q.ranges)===JSON.stringify(r.ranges),'三底的 Core 或模型结构不一致')
  }
  const frames={black:black.bytes,white:white.bytes,matte};
  const bytes=recoverNeutral(frames,r.camera.width,r.camera.height);
  const result={frames:r.frames,health:r.health,sha256:r.sha256,camera:r.camera};
  for(const [label,raw] of Object.entries(frames))fs.writeFileSync(output+'.'+label+'.png',raw);
  fs.writeFileSync(output,bytes);
  put(output+'.native.json',{...result,neutralSha256:sha(bytes),blackSha256:sha(frames.black),whiteSha256:sha(frames.white),matteSha256:sha(matte)});
  return result
 }finally{
  if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^L2D-review-[a-zA-Z0-9]+$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true})
 }
}
