import fs from 'node:fs';
import path from 'node:path';
import {inkBand,contour} from './pen-curves.mjs';

const requireValue=(x,note)=>{if(!x)throw Error(note)};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sizeOK=a=>Array.isArray(a)&&a.length===2&&a.every(n=>Number.isSafeInteger(n)&&n>0&&n<=30000)&&a[0]*a[1]<=120000000;
const colorOK=c=>typeof c==='string'&&/^[\da-f]{6}$/i.test(c);

// 端点和尖点收柄，其余点按相邻弦长定柄，防止短边过冲。
export function anchors(points,loop){
 const n=points.length;
 return points.map(([x,y,corner],i)=>{
  const a=[x,y],prev=points[(i+n-1)%n],next=points[(i+1)%n];
  if(corner||(!loop&&(i===0||i===n-1)))return [a,a,a];
  const h=dist(prev,next)||1;
  const handle=k=>[x+(next[0]-prev[0])*k/h,y+(next[1]-prev[1])*k/h];
  return [a,handle(dist(next,a)/3),handle(-dist(prev,a)/3)];
 });
}
function crossing(p){
 const side=([a,b],[c,d],[x,y])=>Math.sign((c-a)*(y-b)-(d-b)*(x-a));
 for(let i=0;i<p.length;i++)for(let j=i+2;j<p.length;j++){
  const a=p[i],b=p[(i+1)%p.length],c=p[j],d=p[(j+1)%p.length];
  if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return [i,j];
 }
}
export function compilePen(plan){
 const {name,size,outline,strokes=[],color,ink='493940',width=2,place}=plan;
 requireValue(sizeOK(size)&&typeof name==='string'&&/^[\p{L}\d _.-]{1,48}$/u.test(name)&&name.trim(),'请给出画幅 size 与简单的件名 name');
 requireValue(colorOK(color)&&colorOK(ink)&&Number.isFinite(width)&&width>=0.25&&width<=32,'需六位颜色和有效线宽');
 requireValue(Array.isArray(strokes)&&strokes.length<=64,'内纹需要逐条列出，最多64条');
 let target=size,scale=1,offset=[0,0];
 if(place!==undefined){
  requireValue(sizeOK(place?.canvas)&&Number.isFinite(place.scale)&&place.scale>0&&place.scale<=32&&Array.isArray(place.offset)&&place.offset.length===2&&place.offset.every(Number.isFinite),'回装需目标画幅、正的等比倍率及原点');
  ({canvas:target,scale,offset}=place);
 }
 let length=0;
 const paths=[outline,...strokes].map((points,k)=>{
  requireValue(Array.isArray(points)&&points.length>=(k?2:3)&&points.length<=512,'轮廓至少三点，每条内纹至少两点，单条最多512点');
  const line=points.map(p=>{
   requireValue(Array.isArray(p)&&(p.length===2||p.length===3&&p[2]===1)&&p.every(Number.isFinite),'锚点只能为 [x,y] 或 [x,y,1]');
   return p.map((v,i)=>{
    if(i===2)return v;
    const t=v*scale+offset[i];
    requireValue(v>=0&&v<size[i]&&t>=0&&t<target[i],'原图或回装后锚点出界');
    return t;
   });
  });
  for(let i=k?1:0;i<line.length;i++){
   const d=dist(line[i],line[(i+line.length-1)%line.length]);length+=d;
   requireValue(d>.05&&length<=120000,'相邻锚点重复或路径过长，闭合时末点无需重复起点');
  }
  if(!k){
   const area=line.reduce((sum,[x,y],i)=>{const [u,v]=line[(i+1)%line.length];return sum+x*v-y*u},0);
   const cross=crossing(line);
   requireValue(!cross,'轮廓折线自交，请复核边序号 '+cross);
   requireValue(Math.abs(area)>1&&new Set(line.map(a=>a.slice(0,2).join(','))).size===line.length,'底形退化或重复锚点');
  }
  return {p:anchors(line,!k),closed:!k};
 });
 const [base,...inside]=paths,thick=width*scale;
 const layers=[{label:'底色',color,paths:[base]}];
 if(inside.length)layers.push({label:'内纹',color:ink,clip:true,paths:inside.map(q=>({closed:true,p:inkBand(q,thick*.57,[.035,.86,1,.66,.02])}))});
 layers.push({label:'连续外轮廓',color:ink,paths:contour(base,thick)});
 for(const {paths} of layers)requireValue(paths.length&&paths.every(q=>q.p.length>1&&q.p.flat(2).every(Number.isFinite)),'拟合失败，请减少密集锚点');
 return {name,size:target,layers};
}

// 仅创建新文档，不接收脚本片段、文件路径或执行命令，不保存或关闭用户文档。
function drawInPhotoshop(data){
 var old=app.preferences.rulerUnits,dialogs=app.displayDialogs;
 try{
  app.preferences.rulerUnits=Units.PIXELS;app.displayDialogs=DialogModes.NO;
  var s=stringIDToTypeID,c=charIDToTypeID;
  var doc=app.documents.add(data.size[0],data.size[1],72,data.name,NewDocumentMode.RGB,DocumentFill.TRANSPARENT);
  var empty=doc.activeLayer,g=doc.layerSets.add();g.name=data.name;
  for(var i=0;i<data.layers.length;i++){
   var item=data.layers[i],paths=[];
   for(var j=0;j<item.paths.length;j++){
    var q=item.paths[j],points=[],sub=new SubPathInfo();
    sub.closed=true;sub.operation=q.sub?ShapeOperation.SHAPESUBTRACT:ShapeOperation.SHAPEADD;
    for(var k=0;k<q.p.length;k++){
     var t=q.p[k],pt=new PathPointInfo();pt.kind=PointKind.CORNERPOINT;
     pt.anchor=t[0];pt.leftDirection=t[1];pt.rightDirection=t[2];points.push(pt);
    }
    sub.entireSubPath=points;paths.push(sub);
   }
   var label=item.label+' ｜ '+data.name,pa=doc.pathItems.add(label,paths);
   var before=g.artLayers.length;
   doc.activeLayer=g.artLayers.add();pa.select();
   var col=new SolidColor();col.rgb.hexValue=item.color;
   var ds=new ActionDescriptor(),ref=new ActionReference(),lay=new ActionDescriptor(),f=new ActionDescriptor(),color=new ActionDescriptor();
   ref.putClass(s('contentLayer'));ds.putReference(c('null'),ref);
   color.putDouble(c('Rd  '),col.rgb.red);color.putDouble(c('Grn '),col.rgb.green);color.putDouble(c('Bl  '),col.rgb.blue);
   f.putObject(c('Clr '),s('RGBColor'),color);lay.putObject(c('Type'),s('solidColorLayer'),f);
   ds.putObject(c('Usng'),s('contentLayer'),lay);executeAction(c('Mk  '),ds,DialogModes.NO);
   var ly=doc.activeLayer;ly.name=label;
   if(ly.parent.name!==g.name)ly.move(g,ElementPlacement.INSIDE);
   if(g.artLayers.length>before+1)g.artLayers[1].remove();
   if(item.clip){doc.activeLayer=ly;ly.grouped=true}
   if(i>0)pa.remove();
  }
  empty.remove();doc.activeLayer=g;
  return g.name+' / '+g.artLayers.length+' / '+doc.pathItems.length;
 }finally{app.preferences.rulerUnits=old;app.displayDialogs=dialogs}
}
function readData(file){
 requireValue(/\.json$/i.test(file)&&fs.statSync(file).size<=512*1024,'请提供不超过512 KB的 JSON 坐标文件');
 return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
}
export function resolvePen(template,values){
 const plan=structuredClone(template);
 requireValue(Array.isArray(values)&&values.length&&values.every(Number.isFinite),'补点表须为非空数字数组');
 let n=0;
 for(const line of [plan.outline,...(plan.strokes??[])]){
  requireValue(Array.isArray(line),'请提供轮廓和内纹锚点');
  for(const p of line){
   requireValue(Array.isArray(p),'请提供锚点坐标');
   for(let i=0;i<2;i++)if(p[i]===null)p[i]=values[n++];
  }
 }
 requireValue(n===values.length,'待补坐标 '+n+' 个，收到 '+values.length+' 个');
 return plan;
}
export function penScript(file,table){
 const plan=readData(file);
 const data=compilePen(table?resolvePen(plan,readData(table)):plan);
 return {data,script:'('+drawInPhotoshop.toString()+')('+JSON.stringify(data)+');'};
}
export function penFile(file,table){
 const {data,script}=penScript(file,table);
 const dest=path.resolve(file).replace(/\.json$/i,'.jsx');
 fs.writeFileSync(dest,'#target photoshop\n'+script+'\n',{flag:'wx'});
 return {file:dest,size:data.size,layers:data.layers.map(l=>l.label),executed:false,note:'已生成 JSX。请在 Photoshop 中运行，另存 PSD、重开检查。尚未验收画面。'};
}
