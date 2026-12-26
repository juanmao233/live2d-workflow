import {PNG} from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {need,safe,append,read,put,record,frozen,artwork,verifyFile,copyIn,fileRef,validActor,textVal,hashFile} from './state.mjs';
import {upstream,idRe} from './contract.mjs';
import {imageInfo} from './vision.mjs';

export function comparePixels(base,shade,mask,result,material=true){
 need(typeof material==='boolean','材质开关必须为 true 或 false');
 const png=f=>{
  const info=imageInfo(f);need(info.format==='png'&&info.width*info.height<=70e6,'物件必须是尺寸可检的 PNG');
  return PNG.sync.read(fs.readFileSync(f),{checkCRC:true})
 };
 const a=png(base),b=png(shade),m=png(mask),c=result?png(result):null;
 for(const x of [b,m,...c?[c]:[]])need(x.width===a.width&&x.height===a.height,'本件平涂、二分、允许区域与回装必须同尺寸');
 let allowed=0,visible=0,escape=0,alpha=0,outside=0,changed=0,chromatic=0,nonBlack=0;
 for(let i=0;i<a.data.length;i+=4){
  // Treat uncovered RGB as irrelevant. A barely visible bright pixel cannot grant editing rights.
  const v=a.data[i+3],gray=m.data[i],opacity=m.data[i+3];
  if(opacity&&(gray!==m.data[i+1]||gray!==m.data[i+2]))chromatic++;
  if(opacity&&gray)nonBlack++;
  const permitted=material&&gray*opacity>=128*255;
  if(v>0)visible++;
  if(permitted){allowed++;if(!v)escape++}
  if(v!==b.data[i+3]||c&&v!==c.data[i+3])alpha++;
  if(v&&c&&(b.data[i]!==c.data[i]||b.data[i+1]!==c.data[i+1]||b.data[i+2]!==c.data[i+2])){changed++;if(!permitted)outside++}
 }
 need(!chromatic,'采用蒙版需为灰阶，发现 '+chromatic+' 个非灰阶可见像素');
 need(visible>0,'物件为空');
 if(material)need(allowed>0,'白色采用区域为空，蒙版灰度乘以不透明度后需达到 128');
 else need(!nonBlack,'未授权材质的物件只允许全黑或全透明蒙版');
 need(!escape,'允许区域越出原件 '+escape+' 像素');
 need(!alpha,'原始 Alpha 被改变 '+alpha+' 像素');need(!outside,'允许区以外颜色被改变 '+outside+' 像素');
 return {visible,allowed,changed}
}
function can(st,actor){
 validActor(st,actor);need(!st.pending&&['pilotPaint','paint'].includes(st.stage),'当前步骤不允许派发或收取材质任务')
}
export function issue(st,actor,id,instruction){
 can(st,actor);need(textVal(instruction,8),'请说明本件材质、光影、允许范围和禁改项');
 need(idRe.test(id)&&!Object.hasOwn(st.jobs,id),'物件 ID 不可用或已有任务，请先退回旧任务');
 need(st.makers.includes(actor),'先用本人的身份运行 next 领取任务');
 const [base,shade]=upstream(st.stage),obj=record(st,base,'objects').items.find(x=>x.id===id);
 need(obj?.material===true,'未在冻结台账中授权该件材质生成');
 if(obj.group!=='head')need(st.headProof,'必须先完成本批头肩回装与独立复核');
 const name=randomUUID(),dir='requests/'+name;
 const refs={},spec={flat:frozen(st,base,'base_'+id),shade:frozen(st,shade,'shade_'+id),mask:frozen(st,shade,'mask_'+id),reference:artwork(st,obj.group==='head'?'portrait':'standing')};
 for(const [key,f] of Object.entries(spec))refs[key]=copyIn(st.root,f,dir+'/'+key+path.extname(f),hashFile(f));
 const prompt='只处理物件 '+id+'。第一份二分原件固定轮廓、坐标、留白及影形。第二份原设决定光色与笔触。第三份蒙版白色区域可采用，第四份平涂固定几何。返回同位材质样本，保留原始形态、接缝、真孔，不加入邻件、背景或文字。\n'+instruction;
 const job={name,id,actor,stage:st.stage,previous:st.passed.at(-1).seal,inputs:['shade','reference','mask','flat'].map(k=>refs[k]),prompt};
 const req=safe(st.root,dir+'/request.json',false);put(req,job,true);refs.request=fileRef(st.root,req);
 append(st,'issued',{id,name,actor,refs},'已派发 '+id+' 原位材质任务');return job
}
export function receive(st,actor,id,file,tool){
 can(st,actor);
 const j=Object.hasOwn(st.jobs,id)?st.jobs[id]:null;
 need(j&&j.actor===actor&&!j.raw,'请按当前制作人领取的有效任务收件');need(textVal(tool,2),'缺生成工具记录');
 const f=fs.realpathSync(file);need(!imageInfo(f).empty,'返回图为空');
 const h=hashFile(f);need(!Object.values(j.refs).some(x=>x.sha256===h),'返回样本与输入完全相同，应退件或记录保留原样');
 const r=copyIn(st.root,f,'requests/'+j.name+'/response'+(imageInfo(f).format==='png'?'.png':'.jpg'),h);
 append(st,'received',{id,raw:r,tool},'收到 '+id+' 样本，待按蒙版回装');return {job:j.name,raw:r}
}
export function discard(st,actor,id,why){
 can(st,actor);need(Object.hasOwn(st.jobs,id)&&textVal(why,5),'退件需指定任务与具体原因');
 need(!(st.headProof&&record(st,upstream(st.stage)[0],'objects').items.find(x=>x.id===id)?.group==='head'),'头肩已采用，改动请退回 paint');
 append(st,'rejectedJob',{id,actor,reason:why},'局部重做 '+id+' '+why)
}
export function validateColors(st,rows,link,headOnly=false){
 const [base,light]=upstream(st.stage),objects=record(st,base,'objects').items.filter(x=>!headOnly||x.group==='head');
 need(Array.isArray(rows)&&objects.length===rows.length&&new Set(rows.map(x=>x.id)).size===rows.length,'材质清单须覆盖本批每件且无重复');
 const reports={};let used=0;
 for(const obj of objects){
  const id=obj.id,entry=rows.find(x=>x.id===id);need(entry&&textVal(entry.reason,5),'缺少采用或保留依据 '+id);
  const j=Object.hasOwn(st.jobs,id)?st.jobs[id]:null;
  const result=link('result_'+id,entry.path),from=frozen(st,light,'shade_'+id);
  if(obj.material&&entry.job){
   need(j?.raw&&j.name===entry.job,'本件没有有效的返回记录 '+id);
   for(const r of Object.values(j.refs))verifyFile(st.root,r);verifyFile(st.root,j.raw);used++;
  }else{
   need(!entry.job&&!j&&hashFile(result)===hashFile(from),'未授权修改、未退件或保留稿与二分不符 '+id);
  }
  reports[id]=comparePixels(frozen(st,base,'base_'+id),from,frozen(st,light,'mask_'+id),result,obj.material);
  if(entry.job)need(reports[id].changed>0,'采用样本没有带来可见变化 '+id);
  if(!headOnly&&st.headProof&&obj.group==='head')need(st.headProof.files['result_'+id]?.sha256===hashFile(result),'已审头肩被改动，请回退 '+id)
 }
 need(used>0,'缺少已采用的真实材质样本，不能跳过材质验证');return reports
}
