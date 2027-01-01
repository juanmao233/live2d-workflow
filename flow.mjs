#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {HOME,MANUAL,stages,checks} from './lib/contract.mjs';
import {load,blank,append,policy,need,verify,put,safe,cleanId,hashFile,copyIn,mkdir,exclusive} from './lib/state.mjs';
import {study,qualify} from './lib/learning.mjs';
import {stateInfo,report,task,checkSubmit,reviewPacket,review,rollback,accept,release} from './lib/work.mjs';
import {issue,receive,discard} from './lib/material.mjs';
import {compareImages,imageInfo} from './lib/vision.mjs';
import {inspectAsset} from './lib/assets.mjs';
import {inspectDrawing,penMap} from './lib/drawing.mjs';
import {penFile} from './lib/pen.mjs';
import {scanInk} from './lib/pen-scan.mjs';
import {nativeDoctor} from './lib/native.mjs';

const help=`Live2D · 白山茶 V57 工序调度
node flow.mjs start [立绘.png 或目录] [--portrait 头像.png] [--name 版本名] [--authority 外部签审目录]
node flow.mjs check-art art.json | check-trial trial.json    仅只读检查，不放行
node flow.mjs pen-scan 小样.png 左 上 右 下 行距   读取黑线所在的原图坐标
node flow.mjs pen-map art.json 小样ID   重算第三讲回装画布、对照图与勾线原点
node flow.mjs pen 零件.json [补点表.json]    另存 Photoshop 勾线脚本，需在编辑器运行并复核
node flow.mjs doctor | list | compare 原图 候选图 --mode structure | inspect 文件 --kind psd
在生成的项目目录执行 node run.mjs 加以下命令，也可用 node flow.mjs 在根目录加 --run 项目名
  read --by Maker          读册并领取本身份核验题
  qualify --by Maker       提交 knowledge/Maker.json
  next --by Maker          取得当前步骤和输入清单
  issue 物件ID --by Maker --prompt "本件允许的材质描述"
  receive 物件ID 样本路径 --by Maker --tool image_gen
  discard 物件ID --by Maker --reason "退件理由"
  check | submit --by Maker
  review-packet | review --by Reviewer
  rollback 步骤 --by Maker --reason "退回至此的理由"
  status | audit | report
  accept --by 创作者 --sha 候选摘要 --reason "采用意见"     仅创作者
  release                 仅在创作者签收后写入独立发布目录
详见 manual/自动验收操作.md`;
function parse(argv){
 const args=[],options=Object.create(null);
 for(let i=0;i<argv.length;i++){
  const t=argv[i];
  if(t.startsWith('--')){
   need(['--portrait','--name','--by','--run','--mode','--kind','--prompt','--tool','--reason','--sha','--authority'].includes(t)&&argv[i+1]&&!argv[i+1].startsWith('--')&&!Object.hasOwn(options,t.slice(2)),'参数未知、缺值或重复 '+t);options[t.slice(2)]=argv[++i]
  }else args.push(t)
 }
 return {cmd:args.shift()||'help',args,o:options}
}
function source(input,portrait){
 const main=path.resolve(input||path.join(HOME,'inbox'));
 need(fs.existsSync(main),'请将一张全身立绘放入 inbox，或指定原画文件');
 let f=main,p=portrait&&path.resolve(portrait);
 if(fs.statSync(main).isDirectory()){
  const items=fs.readdirSync(main,{withFileTypes:true}).filter(a=>a.isFile()&&/\.(png|jpe?g)$/i.test(a.name)).map(a=>path.join(main,a.name));
  need(items.length,'投图目录为空。放入一张全身 PNG/JPEG，可加名含「头像」或 portrait 的参考图');
  if(items.length===1)f=items[0];
  else{
   const faces=items.filter(x=>/(头像|portrait)/i.test(path.basename(x))||x===p),bodies=items.filter(x=>!faces.includes(x));
   need(faces.length===1&&bodies.length===1&&(!p||faces[0]===p),'多图用途不明确。请显式指定全身图及 --portrait 头像图，或每个角色一个目录');f=bodies[0];p=faces[0]
  }
 }
 const files=p?{standing:f,portrait:p}:{standing:f};
 const images={};for(const [k,v]of Object.entries(files)){
  need(fs.statSync(v).isFile(),'原画应为 PNG/JPEG 文件');
  images[k]=imageInfo(v);need(!images[k].empty,'原画为空白 '+k);
 }
 return {files,images,stem:path.parse(f).name}
}
export function init(input,o={},storage=path.join(HOME,'runs')){
 const {files,images,stem}=source(input,o.portrait),p=policy(),h=hashFile(files.standing);
 const auto=(stem.replace(/[^\p{L}\d_-]/gu,'_').slice(0,34)||'角色')+'_'+h.slice(0,7)+(files.portrait?'_'+hashFile(files.portrait).slice(0,5):'');
 const name=cleanId(o.name||auto),authority=o.authority?fs.realpathSync(path.resolve(o.authority)):null;
 mkdir(storage);const root=safe(storage,name,false);
 if(authority){
  need(fs.statSync(authority).isDirectory()&&!authority.toLowerCase().startsWith(root.toLowerCase()),'审批目录应独立于项目');
 }
 if(fs.existsSync(root)){
  const s=load(root);verify(s);
  need(s.cfg.name===name&&s.cfg.authority===authority&&Object.keys(s.cfg.originals).length===Object.keys(files).length&&Object.entries(files).every(([k,f])=>s.cfg.originals[k].sha256===hashFile(f)),'目标名称已存在且输入不同。请指定独立 --name');
  report(s);return {...stateInfo(s),resumed:true}
 }
 const temp=safe(storage,'_creating_'+randomUUID(),false);fs.mkdirSync(temp);
 const st=blank(temp),originals={};
 for(const [role,f]of Object.entries(files))originals[role]=copyIn(temp,f,'originals/'+role+'.'+(images[role].format==='png'?'png':'jpg'),hashFile(f));
 for(const d of ['work','review','knowledge','requests','templates','snapshots'])mkdir(safe(temp,d,false));
 for(const f of fs.readdirSync(path.join(MANUAL,'03_新角色模板')))fs.copyFileSync(safe(MANUAL,'03_新角色模板/'+f),safe(temp,'templates/'+f,false),fs.constants.COPYFILE_EXCL);
 const cfg={uuid:randomUUID(),name,created:new Date().toISOString(),originals,authority,...p,size:{width:images.standing.width,height:images.standing.height}};
 append(st,'init',cfg,'锁定 '+Object.keys(files).length+' 张原画，保留 V57 模板和确认稿');
 put(safe(temp,'run.mjs',false),"import { main } from '../../flow.mjs';\nimport {fileURLToPath} from 'node:url';\nmain(process.argv.slice(2),fileURLToPath(new URL('.',import.meta.url)));\n",true);
 const intro='当前项目 '+name+'。在此目录先执行 node run.mjs audit，读取 ../../AGENTS.md 和 ../../manual/自动验收操作.md。实际打开 originals 中的原画。每个新执行者都用独立身份执行 node run.mjs read --by 身份，填 knowledge/身份.json 后执行 node run.mjs qualify --by 身份。只要求读册时，复述禁改项、三组首件、最难动作和能力缺口后停下。\n开启目标后按 node run.mjs status 的下一步执行。逐步提交实件，交给另一位实际复核者。不得跨工序，不得更改验收程序或代替创作者签收。交付到待创作者审片并报告未测范围。\n';
 put(safe(temp,'AGENTS.md',false),intro,true);
 put(safe(temp,'交给AI.txt',false),intro,true);
 fs.renameSync(temp,root);st.root=root;report(st);
 return {...stateInfo(st),instructions:'在项目目录读取 AGENTS.md，原画在 originals。看板位于 审片.html。',resumed:false}
}
function choose(selected,local){
 if(local){need(!selected,'项目内不能改派其他项目');return path.resolve(local)}
 const runs=path.join(HOME,'runs');if(selected)return safe(runs,cleanId(selected));
 const names=fs.readdirSync(runs).filter(n=>fs.existsSync(path.join(runs,n,'HEAD.json'))&&!n.startsWith('_creating_'));
 need(names.length===1,'根目录有零个或多个项目，请先 start 或指定 --run 项目名');return safe(runs,names[0])
}
function perform(st,cmd,args,o){
 const by=o.by;
 if(cmd==='rollback'){
  const at=stages.findIndex(s=>s.id===args[0]);need(at>=0,'未知工序');
  verify(st,{until:at,pending:false,jobs:false});return rollback(st,by,args[0],o.reason)
 }
 verify(st,{jobs:cmd!=='discard'});
 switch(cmd){
  case 'read':return study(st,by);
  case 'qualify':qualify(st,by);return {...stateInfo(st),understanding:{actor:by,quiz:'10/10',application:st.actors[by].application,scope:'核验仅覆盖情境选择题和判断登记。执行能力须由首件与回放实测。只要求读册时请在此停下。'}};
  case 'next':return task(st,by);
  case 'check':case 'submit':return checkSubmit(st,by,cmd==='submit');
  case 'issue':return issue(st,by,args[0],o.prompt);
  case 'receive':need(args[1],'请指定生成结果文件');return receive(st,by,args[0],args[1],o.tool);
  case 'discard':discard(st,by,args[0],o.reason);return stateInfo(st);
  case 'review-packet':return reviewPacket(st,by);
  case 'review':return review(st,by);
  case 'accept':return accept(st,by,o.sha,o.reason);
  case 'release':return release(st);
  case 'audit':return {...stateInfo(st),chain:st.last,events:st.events.length,verified:'当前版本、事件链和各已验步骤的冻结证据。未赋予新的艺术或实机结论。'};
  case 'status':case 'report':return stateInfo(st);
  default:throw Error('不支持此操作。运行 help 查看命令')
 }
}
export function execute(argv,local){
 const {cmd,args,o}=parse(argv);
 if(cmd==='help')return help;
 if(cmd==='doctor')return {node:process.version,engine:policy(),stages:stages.length,checks:Object.keys(checks).length,core:nativeDoctor(),note:'工作流不附带图像生成模型、PSD 编辑器、Cubism Core 或摄像头。制作能力另用首件验证。'};
 if(cmd==='list')return stages;
 if(cmd==='check-art'||cmd==='check-trial'){need(args.length===1,'只接受一个记录文件');return inspectDrawing(args[0],cmd==='check-trial')}
 if(cmd==='pen-scan'){need(args.length===6,'参数为 PNG 左 上 右 下 行距');return scanInk(args[0],args.slice(1,5).map(Number),Number(args[5]))}
 if(cmd==='pen-map'){need(args.length===2,'请指定回装表和小样ID');return penMap(...args)}
 if(cmd==='pen'){need(args.length===1||args.length===2,'请指定一个零件坐标文件，可追加一份补点表');return penFile(...args)}
 if(cmd==='compare'){const data=compareImages(args[0],args[1],{mode:o.mode||'structure'});return data}
 if(cmd==='inspect')return inspectAsset(args[0],o.kind);
 if(cmd==='start'){need(!local,'项目内不应创建其他项目');need(args.length<=1,'start 仅接受一个输入目录或立绘文件');return init(args[0],o)}
 const root=choose(o.run,local);
 return exclusive(root,()=>{
  const st=load(root);const before=st.events.length;
  try{return perform(st,cmd,args,o)}
  finally{if(st.events.length!==before||cmd==='report')report(st)}
 })
}
export function main(argv,local){
 try{
  const result=execute(argv,local);
  if(result?.reading)console.log(result.reading+'\n\n'+result.instructions+'\n'+result.file);
  else console.log(typeof result==='string'?result:JSON.stringify(result,null,2));
  if(result?.ok===false)process.exitCode=2;
 }catch(e){console.error(JSON.stringify({decision:'BLOCK',reason:e.message},null,2));process.exitCode=2}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2))

