// Image measurements only. No drawing, mutation of source pixels or automatic registration.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';

const modes = {
  structure: { minIoU:.965, minLocalIoU:.94, gap:.018 },
  alpha:     { minIoU:.998, minLocalIoU:.996, gap:.005, alphaMAE:1.0 },
  neutral:   { minIoU:.975, minLocalIoU:.95, gap:.014, rgbMAE:6, changed:.065, tileMAE:30 },
  portrait:  { minIoU:.96, minLocalIoU:.945, gap:.018, rgbMAE:10, changed:.11, tileMAE:34 }
};
const round = n => +n.toFixed(6);
const pct = n => (n*100).toFixed(2)+'%';
const median = a => a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
const has = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const maxSide=2048;
const sig=Buffer.from([137,80,78,71,13,10,26,10]);

function validateDimensions(width,height) {
  if(!(width>0&&height>0&&width<=32768&&height<=32768&&width*height<=100_000_000))
    throw Error('图像尺寸超限，请交原位等比预览，最大 1 亿像素，单边上限 32768。');
}
function decode(file) {
  const st=fs.statSync(file);
  if(!st.isFile()||!st.size||st.size>512*1024*1024) throw Error('需要非空图像文件，单份上限 512 MiB。');
  const b=fs.readFileSync(file);
  let im,format;
  if(b.length>=33 && b.subarray(0,8).equals(sig) && b.toString('ascii',12,16)==='IHDR') {
    validateDimensions(b.readUInt32BE(16),b.readUInt32BE(20));
    format='png'; im=PNG.sync.read(b,{checkCRC:true});
  } else if(b[0]===255&&b[1]===216) {
    format='jpeg'; im=jpeg.decode(b,{tolerantDecoding:false,maxMemoryUsageInMB:768});
  } else throw Error('参考与候选需为可解码的 PNG 或 JPEG。');
  const {width,height,data}=im;
  validateDimensions(width,height);
  if(data.length!==4*width*height) throw Error('解码后的像素数与图像尺寸不一致。');
  return {width,height,data,format};
}

// Estimate the matte from a consensus of the four outside edges. Prefer real transparency.
function identify(im) {
  const {width:w,height:h,data:d,format}=im;
  let zero=0,maxAlpha=0,minAlpha=255,variation=false,first=-1;
  for(let i=0;i<d.length;i+=4) {
    const a=d[i+3];
    if(a<=8) zero++;
    if(a>maxAlpha) maxAlpha=a;
    if(a<minAlpha) minAlpha=a;
    if(a>0&&!variation) {
      if(first<0) first=i;
      else if(d[i]!==d[first]||d[i+1]!==d[first+1]||d[i+2]!==d[first+2]) variation=true;
    }
  }
  const info={width:w,height:h,format,empty:maxAlpha===0||(!variation&&minAlpha===maxAlpha),
    minAlpha,maxAlpha,background:'unknown',matte:null,transparentRatio:round(zero/(w*h))};
  if(zero>0&&maxAlpha>8) return {...info,background:'alpha'};
  if(maxAlpha===0) return info;
  const edges=[];
  for(let i=0;i<w;i++) edges.push(4*i,4*((h-1)*w+i));
  for(let i=1;i<h-1;i++) edges.push(4*i*w,4*(i*w+w-1));
  const rgb=[0,1,2].map(c=>median(edges.map(i=>d[i+c])));
  const tol=format==='jpeg'?14:7;
  const fit=edges.reduce((n,i)=>n+(Math.max(...rgb.map((v,c)=>Math.abs(v-d[i+c])))<=tol?1:0),0)/edges.length;
  if(fit>=.60&&minAlpha>=210) return {...info,background:'solid',matte:rgb,edgeConsensus:round(fit)};
  if(minAlpha<128&&maxAlpha>=128) return {...info,background:'alpha'};
  return {...info,edgeConsensus:round(fit)};
}
export function imageInfo(file) { return identify(decode(file)); }

// Area bins share the same crop and origin. Never move, morph or fit outlines.
function sample(im,info,w,h) {
  const {width:sw,height:sh,data:d}=im;
  const matte=info.matte, solid=info.background==='solid',transparent=info.background==='alpha';
  const mask=new Uint8Array(w*h), rgb=new Uint8Array(w*h*3);
  const bgTol=info.format==='jpeg'?14:8;
  for(let y=0;y<h;y++){
    const y0=Math.floor(y*sh/h),y1=Math.floor((y+1)*sh/h);
    for(let x=0;x<w;x++){
      const x0=Math.floor(x*sw/w),x1=Math.floor((x+1)*sw/w);
      let a=0,r=0,g=0,b=0;
      for(let yy=y0;yy<y1;yy++){
        for(let k=(yy*sw+x0)*4,end=(yy*sw+x1)*4;k<end;k+=4){
          const opacity=transparent?d[k+3]:solid&&Math.max(Math.abs(d[k]-matte[0]),Math.abs(d[k+1]-matte[1]),Math.abs(d[k+2]-matte[2]))<=bgTol?0:255;
          a+=opacity; r+=d[k]*opacity; g+=d[k+1]*opacity; b+=d[k+2]*opacity;
        }
      }
      const p=y*w+x;
      mask[p]=Math.round(a/((x1-x0)*(y1-y0)));
      if(a){rgb[p*3]=Math.round(r/a);rgb[p*3+1]=Math.round(g/a);rgb[p*3+2]=Math.round(b/a)}
    }
  }
  return {mask,rgb,w,h};
}
function regionSpec(regions) {
  if(!Array.isArray(regions)||regions.length>32) throw Error('局部区域必须为数组，最多 32 项。');
  const names=new Set(['整幅']);
  for(const spec of regions){
    if(!spec||typeof spec.name!=='string'||!spec.name.trim()||names.has(spec.name)) throw Error('局部区域需要非空、不重复的名称。');
    const b=spec.box;names.add(spec.name);
    if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]<0||b[1]<0||b[2]<=0||b[3]<=0||b[0]+b[2]>1.00000001||b[1]+b[3]>1.00000001)
      throw Error('区域 '+spec.name+' 需要归一化 [左,上,宽,高]，且不能超出画布。');
  }
  return [{name:'整幅',box:[0,0,1,1]},...regions];
}
function getGaps(mask,w,y,left,right,threshold,minWidth) {
  const gaps=[];
  let start=-1;
  for(let x=left;x<right;x++){
    if(mask[y*w+x]<threshold){if(start===-1) start=x}
    else if(start!==-1){
      if(start>left&&x-start>=minWidth)gaps.push({x:start,end:x,width:x-start});
      start=-1;
    }
  }
  return gaps;
}
// Pair overlapping negative spaces in the same scanline. Include added and lost gaps.
function largestChange(a,b){
  let worst=null,best=0;
  const pass=(from,to,reversed)=>{
    let j=0;
    for(const g of from){
      while(j<to.length&&to[j].end<=g.x)j++;
      let overlap=0,m=null;
      for(let i=j;i<to.length&&to[i].x<g.end;i++){
        const q=to[i],n=Math.min(q.end,g.end)-Math.max(q.x,g.x);
        if(n>overlap){m=q;overlap=n}
      }
      const delta=Math.abs(g.width-(m?.width||0));
      if(delta>best){
        best=delta;worst={ref:reversed?m:g,candidate:reversed?g:m,delta};
      }
    }
  };
  pass(a,b,false);pass(b,a,true);return worst;
}

function scanGaps(a,b,rect,threshold,params) {
  const {x0,y0,x1,y1}=rect,w=a.w,areaWidth=x1-x0;
  const limit=Math.max(3,Math.ceil(areaWidth*params.gap));
  const minimum=Math.max(1,Math.round(areaWidth*.002));
  const runLimit=Math.max(3,Math.ceil((y1-y0)*.006));
  let current=0,currentWorst=null,longest=0,worst=null;
  for(let y=y0;y<y1;y++){
    const ref=getGaps(a.mask,w,y,x0,x1,threshold,minimum);
    const got=getGaps(b.mask,w,y,x0,x1,threshold,minimum);
    const diff=largestChange(ref,got);
    if(diff&&diff.delta>=limit) {
      current++;
      if(!currentWorst||diff.delta>currentWorst.delta) currentWorst={y,normalizedY:round(y/a.h),...diff};
      longest=Math.max(longest,current);
      if(current>=runLimit&&(!worst||currentWorst.delta>worst.delta)) worst=currentWorst;
    } else {current=0;currentWorst=null}
  }
  return {limit,runLimit,longest,worst};
}

// Explicit probes operate in normalized full-image coordinates. Seed each at a
// known interior gap of the reference rather than silently relocating a landmark.
function probes(scans,ref,candidate,threshold,issues) {
  if(!Array.isArray(scans)||scans.length>128)throw Error('负形探针需为数组，最多 128 项。');
  return scans.map(({name,x,y})=>{
    if(typeof name!=='string'||!name.trim()||![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<1))
      throw Error('负形探针需要名称和 0 至 1 之间的归一化横纵坐标，不含 1。');
    const px=Math.floor(x*ref.w),py=Math.floor(y*ref.h);
    const lookup=row=>getGaps(row.mask,row.w,py,0,row.w,threshold,1).find(g=>g.x<=px&&g.end>px);
    const a=lookup(ref),b=lookup(candidate),tolerance=a?Math.max(2,Math.ceil(a.width*.12)):0;
    if(!a)issues.push(name+' 探针未落在参考稿内部空隙。');
    else if(!b)issues.push(name+' 原有内部空隙消失或移位。');
    else if(Math.max(Math.abs(a.width-b.width),Math.abs(a.x-b.x),Math.abs(a.end-b.end))>tolerance)
      issues.push(name+' 探针 y='+py+' 空隙 '+a.width+' → '+b.width+'，宽度或边界偏差超过 '+tolerance+' 检测像素。');
    return {name,x,y,px,py,tolerance,ref:a||null,candidate:b||null};
  });
}

function measure(ref,cand,idx,spec,threshold,params,matte,issues,warnings) {
  const {w,h}=ref,{name,box}=spec;
  const x0=Math.floor(box[0]*w),y0=Math.floor(box[1]*h);
  const x1=Math.min(w,Math.ceil((box[0]+box[2])*w)),y1=Math.min(h,Math.ceil((box[1]+box[3])*h));
  const rect={x0,y0,x1,y1},pixels=(x1-x0)*(y1-y0);
  const stats={name,box,rect};
  let hit=0,union=0,left=0,right=0,error=0,mae=0,high=0;
  const tile=Math.max(10,Math.min(80,Math.ceil(Math.min(x1-x0,y1-y0)/15)));
  const across=Math.ceil((x1-x0)/tile),nTiles=across*Math.ceil((y1-y0)/tile);
  const tileSum=new Float64Array(nTiles),tileCount=new Uint32Array(nTiles);
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const i=y*w+x,ra=ref.mask[i],ca=cand.mask[i],l=ra>=threshold,r=ca>=threshold;
    error+=Math.abs(ra-ca);
    if(!l&&!r)continue;
    left+=+l;right+=+r;hit+=+(l&&r);union++;
    if(!params.rgbMAE)continue;
    let dist=0;
    for(let c=0;c<3;c++){
      dist+=Math.abs((ref.rgb[i*3+c]-matte[c])*ra-(cand.rgb[i*3+c]-matte[c])*ca);
    }
    dist/=3*255;
    const k=Math.floor((x-x0)/tile)+Math.floor((y-y0)/tile)*across;
    tileSum[k]+=dist;tileCount[k]++;
    mae+=dist;
    if(dist>=30)high++;
  }
  stats.refPixels=left;stats.candidatePixels=right;
  if(!left||!right){
    issues.push(name+' 缺少有效前景，请检查画幅、区域或透明度。');return stats;
  }
  if(pixels<1024||Math.min(left,right)<64)warnings.push(name+' 的有效面积很小，请另查放大局部。');
  const iou=hit/union,limit=idx===0?params.minIoU:params.minLocalIoU;
  stats.iou=round(iou);stats.minIoU=limit;
  if(iou<limit)issues.push(name+' 轮廓交并比 '+pct(iou)+' 低于 '+pct(limit)+'。');
  if(params.alphaMAE){
    stats.alphaMAE=round(error/union);
    if(error/union>params.alphaMAE)issues.push(name+' 透明度差异 '+stats.alphaMAE+' 超过 '+params.alphaMAE+' / 255。');
  }
  if(params.rgbMAE){
    stats.rgbMAE=round(mae/union);stats.changed=round(high/union);
    if(mae/union>params.rgbMAE)issues.push(name+' 前景平均色差 '+stats.rgbMAE+' 超过 '+params.rgbMAE+' / 255。');
    if(high/union>params.changed)issues.push(name+' 色差至少 30 的像素占 '+pct(stats.changed)+'，上限 '+pct(params.changed)+'。');
    let peak=0,index=-1;
    for(let i=0;i<nTiles;i++){
      if(tileCount[i]<Math.max(24,tile*tile*.35)) continue;
      const mean=tileSum[i]/tileCount[i];
      if(mean>peak){peak=mean;index=i}
    }
    if(index>=0){
      const x=x0+index%across*tile,y=y0+Math.floor(index/across)*tile;
      stats.worstTile={x,y,w:Math.min(tile,x1-x),h:Math.min(tile,y1-y),rgbMAE:round(peak)};
      if(peak>params.tileMAE)issues.push(name+' 局部块 ('+x+', '+y+') 平均色差 '+peak.toFixed(2)+' 超过 '+params.tileMAE+' / 255。');
    }
  }
  stats.gaps=scanGaps(ref,cand,rect,threshold,params);
  const g=stats.gaps.worst;
  if(g)issues.push(name+' 内部空隙变化连续至少 '+stats.gaps.runLimit+' 行，y='+g.y+' 宽度 '+(g.ref?.width||0)+' → '+(g.candidate?.width||0)+' 检测像素。');
  return stats;
}

export function compareImages(referencePath,candidatePath,options={}) {
  const {mode='structure',regions=[]}=options, params=modes[mode];
  if(!has(modes,mode))throw Error('未知图像比较模式 '+mode);
  const specs=regionSpec(regions);
  const a=decode(referencePath),left=identify(a),b=decode(candidatePath),right=identify(b);
  const issues=[],warnings=[],metrics={mode,reference:left,candidate:right,limits:{...params},regions:[]};
  const done=()=>({ok:issues.length===0,issues,warnings,metrics});
  if(left.empty||right.empty)issues.push('图像为空白或全透明，无法验收。');
  if(mode==='alpha'&&(left.background!=='alpha'||right.background!=='alpha'))
    issues.push('透明边界核对需要两张带有效透明区的 PNG。');
  const rawW=Math.min(a.width,b.width),rawH=Math.min(a.height,b.height);
  const delta=Math.abs(a.width*b.height-b.width*a.height)/Math.max(a.width*b.height,b.width*a.height);
  metrics.aspectDelta=round(delta);
  if(delta>Math.min(.01,Math.max(.0005,1/Math.min(rawW,rawH))))issues.push('参考图与候选图宽高比不符，请用相同裁框等比导出。');
  if(left.background==='unknown'||right.background==='unknown'){
    if(mode!=='portrait'||left.background==='alpha'||right.background==='alpha')issues.push('无法区分背景与前景，请提交透明图或留有纯色边缘的同位图。');
    else warnings.push('局部未检测到一致的背景，按完整裁框比较色差。');
  }
  if(issues.length)return done();
  const scale=Math.min(1,maxSide/Math.max(rawW,rawH));
  const w=Math.max(1,Math.round(rawW*scale)),h=Math.max(1,Math.round(rawH*scale));
  const threshold=Math.max(1,Math.min(128,Math.ceil(Math.max(left.maxAlpha,right.maxAlpha)/2)));
  metrics.grid={width:w,height:h,threshold};
  const full=left.background==='unknown'||right.background==='unknown';
  const ref=sample(a,full?{background:'unknown'}:left,w,h);
  const cand=sample(b,full?{background:'unknown'}:right,w,h);
  const matte=left.matte||right.matte||[247,243,239];
  metrics.regions=specs.map((spec,i)=>measure(ref,cand,i,spec,threshold,params,matte,issues,warnings));
  metrics.scans=probes(options.scans??[],ref,cand,threshold,issues);
  if(left.matte||right.matte)warnings.push('纯色底的前景由颜色推测，近背景色可能被误分。请以透明稿复核。');
  return done();
}

