// Shared by the read-only drawing exercise and the production validator.
// All files are relative to this submission, never executable.
import path from 'node:path';
import {idRe} from './contract.mjs';
import {need,safe,read,textVal,hashFile} from './state.mjs';
import {imageInfo} from './vision.mjs';
import {PNG} from 'pngjs';
import jpeg from 'jpeg-js';
import fs from 'node:fs';
import {createHash} from 'node:crypto';

// Only compare decoded visible pixels, independent of metadata and hidden RGB.
function visibleStamp(file){
 const {width,height,data}=PNG.sync.read(fs.readFileSync(file));
 for(let i=0;i<data.length;i+=4)if(!data[i+3])data[i]=data[i+1]=data[i+2]=0;
 return createHash('sha256').update(width+'x'+height+':').update(data).digest('hex');
}

const checkText=(x,keys)=>{for(const k of keys)need(textVal(x?.[k],3),'请填写 '+k+' 的实际观察')};
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
function box(v,im,label){
 need(vec(v,4)&&v.every(Number.isSafeInteger),label+' 请用四个整数，顺序为左、上、右、下');
 const [x,y,r,b]=v;
 need(x>=0&&y>=0&&r>x&&b>y&&r<=im.width&&b<=im.height,label+' 越界或为空');
}
function inside(q,[x,y,r,b]){
 return vec(q,2)&&q[0]>=x&&q[1]>=y&&q[0]<=r&&q[1]<=b;
}
export function place(item,source,board){
 const {id,crop,target,scale,anchors}=item;
 box(crop,source,id+' 源裁框');box(target,board,id+' 回装框');
 need(Number.isFinite(scale)&&scale>0,id+' 缺少统一正倍率');
 const [x,y,r,b]=crop,[l,t,u,v]=target;
 need(Math.abs((r-x)*scale-(u-l))<=1&&Math.abs((b-y)*scale-(v-t))<=1,id+' 非等比、单向拉伸或倍率错误');
 need(Array.isArray(anchors)&&anchors.length>=2,id+' 至少两处可见地标');
 const local=new Set(),intended=new Set(),labels=new Set();
 const readings=anchors.map(a=>{
  need(textVal(a?.name,1)&&inside(a.src,crop)&&inside(a.dst,target),id+' 地标缺失或超出选区');
  local.add(a.src.join());intended.add(a.dst.join());labels.add(a.name.trim());
  const q=[l+(a.src[0]-x)*scale,t+(a.src[1]-y)*scale];
  const delta=q.map((z,i)=>z-a.dst[i]);
  need(delta.every(d=>Math.abs(d)<=1),id+' 的 '+a.name+' 无法按当前等比变换落位，核对裁框及目标位置，必要时退回局部稿');
  return {name:a.name,projected:q,offset:delta};
 });
 need([local,intended,labels].every(set=>set.size===anchors.length),id+' 的地标名称或点位重复');
 return {id,crop,target,scale,readings};
}
// A matching formula alone is insufficient. Reject landmarks on a blank patch.
// It still takes a reviewer to identify which stroke this is.
function checkEdges(img,points){
 const buf=fs.readFileSync(img.file);
 const {width,height,data}=img.info.format==='png'?PNG.sync.read(buf):jpeg.decode(buf,{tolerantDecoding:false,maxMemoryUsageInMB:768});
 for(const {point:[x,y],label} of points){
  const low=[255,255,255,255],high=[0,0,0,0];
  for(let j=Math.max(0,Math.floor(y)-3);j<=Math.min(height-1,Math.floor(y)+3);j++){
   for(let i=Math.max(0,Math.floor(x)-3);i<=Math.min(width-1,Math.floor(x)+3);i++){
    const pos=(j*width+i)*4;
    for(let c=0;c<4;c++){
     const v=c===3?data[pos+3]:data[pos+c]*data[pos+3]/255;
     low[c]=Math.min(low[c],v);high[c]=Math.max(high[c],v);
    }
   }
  }
  need(high.some((v,c)=>v-low[c]>=8),label+' 周围未见可辨线缘，请重新量取可见位置');
 }
}
function evidence(get){
 const paths=new Map(),seen=new Map();
 return (key,p,allowSame=false)=>{
  need(typeof p==='string'&&/\.(?:png|jpe?g)$/i.test(p),key+' 缺图片或格式不符');
  const file=get(key,p),info=imageInfo(file),digest=hashFile(file);
  need(!info.empty,key+' 不能是空白图');
  need(!paths.has(file.toLowerCase()),'不得复用同一证据路径 '+key);
  need(!seen.has(digest)||allowSame,'不得复用同一图片 '+key);
  paths.set(file.toLowerCase(),key);seen.set(digest,key);
  return {file,info,digest};
 };
}
export const artTemplate=()=>({
 body:'body.png',face:'face.png',board:'board.png',overlay:'overlay.png',
 bodyNotes:'',faceNotes:'',items:[{id:'Study',file:'study.png',visible:'',inferred:'',decision:'',
 crop:[],scale:null,target:[],anchors:[{name:'',src:[],dst:[]},{name:'',src:[],dst:[]}]}]
});
export const trialTemplate=()=>({id:'',home:'home.png',solo:'solo.png',positive:'positive.png',
 negative:'negative.png',restored:'restored.png',move:'',observation:'',correction:''});

export function checkArt(a,get){
 checkText(a,['bodyNotes','faceNotes']);
 const img=evidence(get);
 const body=img('guideBody',a.body),face=img('guideFace',a.face);
 const board=img('guideBoard',a.board).info,placed=img('guideOverlay',a.overlay),overlay=placed.info;
 need(board.width===overlay.width&&board.height===overlay.height,'整身底图和回装图必须同画布');
 need(Array.isArray(a.items)&&a.items.length,'至少提供一个局部绘制样张');
 const ids=new Set(),inputs=new Map(),pieces=new Set(),points=new Map([[placed,[]]]);
 const placements=a.items.map(i=>{
  need(typeof i?.id==='string'&&idRe.test(i.id)&&!ids.has(i.id.toLowerCase()),'绘制小样 ID 无效或重复');
  ids.add(i.id.toLowerCase());checkText(i,['visible','inferred','decision']);
  if(!inputs.has(i.file))inputs.set(i.file,img('drawing_'+i.id,i.file));
  const source=inputs.get(i.file);
  const placement=place(i,source.info,board);
  if(!points.has(source))points.set(source,[]);
  for(const a of i.anchors){
   points.get(source).push({point:a.src,label:i.id+' 原图 '+a.name});
   points.get(placed).push({point:a.dst,label:i.id+' 回装 '+a.name});
  }
  const identity=source.digest+' '+i.crop.join();
  need(!pieces.has(identity),'相同原图裁框重复登记');pieces.add(identity);
  return {...placement,file:i.file};
 });
 for(const [im,marks] of points)checkEdges(im,marks);
 return {body:body.info,face:face.info,board,placements,visibleLocations:points.get(placed).length};
}

export function checkTrial(a,get,ids){
 need(typeof a?.id==='string'&&idRe.test(a.id)&&(!ids||ids.includes(a.id)),'试摆须指向已登记的首件');
 checkText(a,['move','observation','correction']);
 const img=evidence(get);
 img('trialSolo',a.solo);
 const stamps=[];
 for(const k of ['home','positive','negative','restored']){
  const e=img('trial_'+k,a[k],k==='restored');
  const {width,height,format}=e.info;
  need(format==='png','试摆、复位请用无损 PNG');
  if(stamps.length)need(width===stamps[0].width&&height===stamps[0].height,'试摆前后须保持机位和尺寸');
  stamps.push({width,height,mark:visibleStamp(e.file)});
 }
 need(new Set(stamps.slice(0,3).map(x=>x.mark)).size===3,'试摆两个方向与原位须有实际像素差异');
 need(stamps[3].mark===stamps[0].mark,'复位重开后仍与原位不同，请检查图层和蒙版');
 return {id:a.id,width:stamps[0].width,height:stamps[0].height,resetSame:true};
}

// 第三讲的绘制样张和第四讲的钢笔稿必须共享同一个回装空间。
export function penMap(file,id){
 const root=path.dirname(path.resolve(file)),a=read(path.resolve(file));
 const result=checkArt(a,(_,v)=>safe(root,v));
 const item=result.placements.find(i=>i.id===id);
 need(item,'回装表里没有这件小样');
 const source=a.items.find(i=>i.id===id).file;
 const [x,y]=item.crop,[l,t]=item.target;
 const input=safe(root,source),reference=safe(root,a.overlay),im=imageInfo(input);
 return {id,source,sourceSHA256:hashFile(input),size:[im.width,im.height],
  board:a.board,overlay:a.overlay,overlaySHA256:hashFile(reference),
  place:{canvas:[result.board.width,result.board.height],scale:item.scale,offset:[l-x*item.scale,t-y*item.scale]},
  note:'坐标只对应本次回装画布。以 overlay 核对着装对位，board 是底图。换画幅或改构图后重测。'};
}
export function inspectDrawing(file,trial=false){
 need(file,'请传入 art.json 或 trial.json 路径');
 const f=path.resolve(file),root=path.dirname(f),a=read(f);
 const get=(_,v)=>safe(root,v);
 const result=trial?checkTrial(a,get):checkArt(a,get);
 return {inspection:trial?'静态试摆与复位':'绘制小样与回装',result,
  note:'只读技术核对，没有登记过关。人工仍需核对来源、可见地标、造型、遮挡和取舍。'};
}
