// Local, read-only evidence checks. No shell, no media launch, no extraction to disk.
import fs from 'node:fs';

import path from 'node:path';
import {createHash} from 'node:crypto';
import {crc32,inflateRawSync,inflateSync} from 'node:zlib';

const MiB = 1024 * 1024;
const requireThat = (ok, why) => { if (!ok) throw new Error(why); };
const sha = b => createHash('sha256').update(b).digest('hex');
const nameOf = s => path.posix.basename(s);
const uint64 = (b,i=0) => Number(b.readBigUInt64BE(i));
const ascii = (b,i,n=4) => b.toString('latin1',i,i+n);
const utf8 = new TextDecoder('utf-8',{fatal:true});
const nonempty = (a,what) => {
  requireThat(Array.isArray(a)&&a.length>0,what+' 缺失或为空');
  return a;
};

// Seek over large images and video streams. Hash the actual bytes independently of metadata.
function source(file,fn) {
  const fd=fs.openSync(file,'r');
  try {
    const st=fs.fstatSync(fd), size=st.size;
    requireThat(st.isFile()&&size>0,'证据须为非空文件');
    function read(pos,length) {
      requireThat(Number.isSafeInteger(pos)&&Number.isSafeInteger(length)&&pos>=0&&length>=0&&pos+length<=size,'证据长度不足或偏移越界');
      const out=Buffer.allocUnsafe(length);
      for(let done=0;done<length;) {
        const n=fs.readSync(fd,out,done,length-done,pos+done);
        requireThat(n>0,'读取证据时文件变短'); done+=n;
      }
      return out;
    }
    function hash() {
      const h=createHash('sha256');
      for(let pos=0;pos<size;pos+=MiB) h.update(read(pos,Math.min(MiB,size-pos)));
      return h.digest('hex');
    }
    const r=fn({read,size,hash});
    const after=fs.fstatSync(fd);
    requireThat(after.mtimeMs===st.mtimeMs&&after.size===size,'证据在检查中发生变化，请重新提交');
    return r;
  }finally{fs.closeSync(fd)}
}

function layeredPSD({read,size}) {
  const h=read(0,26), v=h.readUInt16BE(4), psb=v===2, n=psb?8:4;
  requireThat(ascii(h,0)==='8BPS'&&(v===1||psb)&&!h.subarray(6,12).some(Boolean),'PSD/PSB 文件头无效');
  const width=h.readUInt32BE(18),height=h.readUInt32BE(14),channels=h.readUInt16BE(12),depth=h.readUInt16BE(22);
  requireThat(width&&height&&Math.max(width,height)<=(psb?300000:30000)&&channels>=3&&channels<=56,'PSD 尺寸或通道无效');
  requireThat(h.readUInt16BE(24)===3&&[8,16,32].includes(depth),'本流程需要 RGB 分层稿');
  const len=(p,m=n)=>m===8?uint64(read(p,8)):read(p,4).readUInt32BE(0);
  let p=26;
  for(let i=0;i<2;i++)p+=4+len(p,4);
  const section=p+n+len(p); p+=n;
  requireThat(section>=p+n+4&&section+3<=size,'PSD 缺少图层区或合成数据');
  let extent=len(p);p+=n;
  if(!extent) {
    p+=4+len(p,4);
    while(p+12<=section) {
      const b=read(p,8),key=ascii(b,4);
      const z=psb&&['Lr16','Lr32','Layr','LMsk','Mt16','Mt32','Mtrn','Alph','FMsk','lnk2','FEid','FXid','PxSD'].includes(key)?8:4;
      extent=len(p+8,z);p+=8+z;
      if(['Lr16','Lr32','Layr'].includes(key))break;
      p+=Math.ceil(extent/4)*4;extent=0;
    }
  }
  const end=p+extent;
  requireThat(extent>=2&&end<=section,'PSD 无法读取分层记录');
  const count=read(p,2).readInt16BE(0),records=Math.abs(count);p+=2;
  requireThat(records>=2,'PSD 为单层，无法作为分件母稿');
  let layers=0, groups=0,maskLayers=0,channelBytes=0,open=0;
  for(let i=0;i<records;i++) {
    const head=read(p,18),num=head.readUInt16BE(16);
    requireThat(num<=56,'PSD 图层通道计数异常');
    p+=18;
    const fields=read(p,num*(2+n)+16);
    let hasMask=false, hasPixels=false;
    for(let c=0;c<num;c++) {
      const off=c*(n+2),id=fields.readInt16BE(off);
      const bytes=psb?uint64(fields,off+2):fields.readUInt32BE(off+2);
      requireThat(bytes>=2,'PSD 通道记录不完整');
      channelBytes+=bytes;
      if(id<=-2) hasMask=true;
      if(id>=0&&bytes>2) hasPixels=true;
    }
    const tail=num*(n+2);
    requireThat(ascii(fields,tail)==='8BIM','PSD 混合模式签名无效');
    p+=fields.length;
    const extraEnd=p+fields.readUInt32BE(tail+12);
    requireThat(extraEnd<=end,'PSD 图层扩展区越界');
    for(let i=0;i<2;i++) p+=4+len(p,4);
    p+=Math.ceil((read(p,1)[0]+1)/4)*4;
    requireThat(p<=extraEnd,'PSD 图层名称或蒙版损坏');
    let divider=0;
    while(p+12<=extraEnd) {
      const block=read(p,8),key=ascii(block,4);
      const z=psb&&['LMsk','Lr16','Lr32','Layr','Mt16','Mt32','Mtrn','Alph','FMsk','lnk2','FEid','FXid','PxSD'].includes(key)?8:4;
      const sz=len(p+8,z); p+=8+z;
      requireThat(p+sz<=extraEnd,'PSD 图层附加数据越界');
      if((key==='lsct'||key==='lsdk')&&sz>=4)divider=read(p,4).readUInt32BE(0);
      p+=sz+(sz%2);
    }
    p=extraEnd;
    if(divider===1||divider===2){groups++;open++}
    else if(divider===3)open--;
    else if(hasPixels)layers++;
    if(hasMask)maskLayers++;
  }
  requireThat(open===0&&layers>=2,'PSD 分组不匹配或缺少两个有效像素层');
  requireThat(p+channelBytes<=end&&end-(p+channelBytes)<=3,'PSD 图层通道长度与分层区不符');
  const compression=read(section,2).readUInt16BE(0);
  requireThat(compression<=3,'PSD 合成层压缩格式无效');
  if(compression===0)requireThat(section+2+width*height*depth/8*channels<=size,'PSD 合成像素截断');
  if(compression===1) {
    const count=height*channels,z=psb?4:2, start=section+2;
    requireThat(start+count*z<size,'PSD RLE 表截断');
    let sum=0;
    for(let i=0;i<count;i+=16384) {
      const table=read(start+i*z,Math.min(16384,count-i)*z);
      for(let j=0;j<table.length;j+=z)sum+=table.readUIntBE(j,z);
    }
    requireThat(sum>0&&start+count*z+sum<=size,'PSD 合成图像 RLE 数据不完整');
  }
  return {format:psb?'PSB':'PSD',width,height,channels,depth,layers,groups,maskLayers,records,compression,compositeOffset:section,hasMergedAlpha:count<0&&channels>=4};
}

// Flat ISO BMFF sample tables, one chosen video track. Do not trust extension or mvhd alone.
function mp4({read,size}){
  let nodes=0;
  function chunks(start,end){
    const items=[];
    while(start<end){
      requireThat(++nodes<=50000&&start+8<=end,'MP4 容器无效或子块过多');
      const h=read(start,8),typ=ascii(h,4);
      let size=h.readUInt32BE(0),extra=8;
      if(size===1){size=uint64(read(start+8,8));extra=16}
      else if(size===0)size=end-start;
      requireThat(size>=extra&&start+size<=end,'MP4 媒体区截断或长度错误');
      items.push({typ,begin:start+extra,end:start+size});start+=size;
    }
    return items;
  }
  const one=(a,k)=>{
    const c=a.filter(x=>x.typ===k);
    requireThat(c.length===1,'MP4 缺少唯一 '+k+' 表');return c[0];
  };
  const sub=(a,k)=>{const c=one(a,k);return chunks(c.begin,c.end)};
  const get=(c,n=0)=>{
    const bytes=c.end-c.begin;
    requireThat(bytes>=n&&(n||bytes<=32*MiB),'MP4 元数据损坏或过大');
    return read(c.begin,n||bytes);
  };
  const top=chunks(0,size),mdat=top.filter(t=>t.typ==='mdat'&&t.end>t.begin);
  requireThat(mdat.length&&mdat.length<=1024&&get(one(top,'ftyp'),8).length===8,'MP4 缺少实际媒体数据');
  const moov=sub(top,'moov');
  for(const tr of moov.filter(x=>x.typ==='trak')){
    const mdia=sub(chunks(tr.begin,tr.end),'mdia');
    if(ascii(get(one(mdia,'hdlr'),12),8)!=='vide') continue;
    const mdhd=get(one(mdia,'mdhd'),20);
    requireThat(mdhd[0]===0||mdhd[0]===1,'MP4 不支持的媒体头');
    const scale=mdhd[0]?get(one(mdia,'mdhd'),24).readUInt32BE(20):mdhd.readUInt32BE(12);
    const s=sub(sub(mdia,'minf'),'stbl'),sd=get(one(s,'stsd'));
    requireThat(sd.length>=44&&sd.readUInt32BE(4)===1&&sd.readUInt32BE(8)>=36&&sd.readUInt32BE(8)+8<=sd.length,'MP4 视频样本描述损坏');
    const width=sd.readUInt16BE(40),height=sd.readUInt16BE(42),codec=ascii(sd,12);
    requireThat(scale>0&&width>0&&height>0&&['avc1','avc3','hvc1','hev1','av01','vp09','mp4v'].includes(codec),'MP4 尺寸、时基或视频编码无效');
    const table=(k,z)=>{
      const b=get(one(s,k));
      requireThat(b.length>=8&&b.readUInt32BE(4)>0&&8+b.readUInt32BE(4)*z===b.length,'MP4 '+k+' 记录数不符');
      return b;
    };
    const time=table('stts',8);let frames=0,ticks=0;
    for(let i=8;i<time.length;i+=8){
      const n=time.readUInt32BE(i),d=time.readUInt32BE(i+4);
      requireThat(n&&d,'MP4 出现无效的帧时长');
      frames+=n;ticks+=n*d;
    }
    const sizes=get(one(s,'stsz')),unit=sizes.readUInt32BE(4);
    requireThat(frames>1&&frames<=8e6&&Number.isSafeInteger(ticks)&&frames===sizes.readUInt32BE(8)&&sizes.length===(unit?12:12+frames*4),'MP4 帧数、时长或样本长度表不一致');
    const large=s.some(x=>x.typ==='co64'),z=large?8:4;
    const co=table(large?'co64':'stco',z),map=table('stsc',12),blocks=co.readUInt32BE(4);
    requireThat(map.readUInt32BE(8)===1&&blocks<=frames,'MP4 块索引无效');
    let sample=0,j=8;
    const ranges=[];
    mdat.sort((a,b)=>a.begin-b.begin);
    for(let block=1;block<=blocks;block++){
      if(j+12<map.length&&map.readUInt32BE(j+12)===block)j+=12;
      const per=map.readUInt32BE(j+4);
      requireThat(map.readUInt32BE(j+8)===1&&per>0&&sample+per<=frames,'MP4 每块样本数错误');
      const at=8+(block-1)*z,off=large?uint64(co,at):co.readUInt32BE(at);
      let end=off;
      for(let i=0;i<per;i++) {
        const len=unit||sizes.readUInt32BE(12+sample*4); sample++;
        requireThat(len>0,'MP4 样本为空'); end+=len;
      }
      ranges.push([off,end]);
    }
    requireThat(sample===frames&&j+12===map.length,'MP4 存在未引用帧或块');
    let region=0,last=0;
    for(const [off,end]of ranges.sort((a,b)=>a[0]-b[0])){
      while(region<mdat.length&&off>=mdat[region].end)region++;
      requireThat(region<mdat.length&&off>=mdat[region].begin&&end<=mdat[region].end&&off>=last,'MP4 样本区重叠或超出媒体范围');
      last=end;
    }
    const seconds=ticks/scale;
    return {width,height,codec,frames,seconds,fps:frames*scale/ticks};
  }
  throw Error('MP4 找不到有效视频轨');
}

function mocHeader(data,size=data.length){
  requireThat(size>=2048&&data.length>=72&&ascii(data,0)==='MOC3'&&data[4]>0&&data[5]<=1,'MOC3 文件头或长度异常');
  const u=i=>data[5]?data.readUInt32BE(i):data.readUInt32LE(i);
  requireThat(u(64)>=72&&u(64)%4===0&&u(68)>u(64)&&u(68)+12<=size,'MOC3 开始区偏移异常');
  return {version:data[4],endian:data[5]?'BE':'LE'};
}


function inspect(file,kind){
  try {
    return source(file,src=>{
      if(kind==='vtszip')return runtime(src);
      if(kind==='archive')return archive(src);
      const data=kind==='psd'?layeredPSD(src):kind==='video'?mp4(src):kind==='moc'?mocHeader(src.read(0,72),src.size):null;
      requireThat(data,'未知证据种类');
      const sha256=src.hash();
      return {summary:{kind,bytes:src.size,sha256,...data,...(kind==='moc'?{modelSha256:sha256}:{})}};
    });
  } catch(error){
    throw new Error('未通过 '+kind+' 检查（'+nameOf(String(file).replaceAll('\\','/'))+'） '+error.message,{cause:error});
  }
}
export function inspectAsset(file,kind){return inspect(file,kind).summary}
export function verifyRuntimeMatch(zipFile,rebuiltZipFile){
  const a=inspect(zipFile,'vtszip'),b=inspect(rebuiltZipFile,'vtszip');
  const x=fs.statSync(zipFile,{bigint:true}),y=fs.statSync(rebuiltZipFile,{bigint:true});
  requireThat(fs.realpathSync(zipFile)!==fs.realpathSync(rebuiltZipFile)&&(!x.ino||x.dev!==y.dev||x.ino!==y.ino),'重建需来自另一份独立包');
  for(const k of new Set([...a.tree.keys(),...b.tree.keys()])) {
    requireThat(a.tree.has(k)&&b.tree.has(k),'重建前后文件清单不同 '+k);
    requireThat(a.tree.get(k)===b.tree.get(k),'重建前后内容不同 '+k);
  }
  const {files,modelSha256,runtimeSha256}=a.summary;
  return {ok:true,files,modelSha256,runtimeSha256,sourceSha256:a.summary.sha256,rebuiltSha256:b.summary.sha256};
}


// V57 distribution profile: a single model directory, standard ZIP, no executable payload.
function portable(raw,dir=false){
  requireThat(typeof raw==='string'&&raw.length>0&&raw.length<=1024,'ZIP 或资源路径为空或过长');
  let key=raw.replaceAll('\\','/');
  if(dir&&key.endsWith('/'))key=key.slice(0,-1);
  for(const segment of key.split('/')){
    requireThat(segment&&segment!=='.'&&segment!=='..'&&!/[<>:"|?*\u0000-\u001f]/u.test(segment)&&!/[ .]$/.test(segment)
      &&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment),'不接受绝对路径、父目录或不可移植名称 '+raw);
  }
  return key;
}
function zipEntries({size,read},isSource=false){
  // No ZIP64, encrypted entries, split archives, symlinks or silent filename rewrites.
  requireThat(size>=22&&size<=(isSource?2048:1024)*MiB,'运行 ZIP 超过限制或短于目录头');
  const tail=read(Math.max(0,size-65557),Math.min(size,65557));
  let e=tail.length-22;
  while(e>=0&&(tail.readUInt32LE(e)!==0x06054b50||e+22+tail.readUInt16LE(e+20)!==tail.length))e--;
  requireThat(e>=0,'ZIP 尾目录不存在');
  const count=tail.readUInt16LE(e+10),len=tail.readUInt32LE(e+12),cd=tail.readUInt32LE(e+16);
  requireThat(tail.readUInt32LE(e+4)===0&&tail.readUInt16LE(e+8)===count&&count>0&&count<=4096
    &&len<=16*MiB&&cd+len===size-tail.length+e,'ZIP 目录超限或分卷格式不支持');
  const index=read(cd,len),entries=new Map(),seen=new Set(),ranges=[];
  let p=0,total=0;
  for(let i=0;i<count;i++){
    requireThat(p+46<=len&&index.readUInt32LE(p)===0x02014b50,'ZIP 目录项损坏');
    const flags=index.readUInt16LE(p+8),method=index.readUInt16LE(p+10),crc=index.readUInt32LE(p+16);
    const packed=index.readUInt32LE(p+20),bytes=index.readUInt32LE(p+24);
    const namesize=index.readUInt16LE(p+28),ex=index.readUInt16LE(p+30),comment=index.readUInt16LE(p+32);
    const kind=index.readUInt16LE(p+40)&0xf000,off=index.readUInt32LE(p+42);
    requireThat(index.readUInt16LE(p+34)===0&&[0,0x4000,0x8000].includes(kind),'ZIP 中含链接或不支持的条目');
    requireThat((flags&~0x80e)===0&&[0,8].includes(method)&&p+46+namesize+ex+comment<=len,'ZIP 加密、异常压缩或文件名损坏');
    const raw=index.subarray(p+46,p+46+namesize),name=utf8.decode(raw);
    const dir=/[\\/]$/.test(name),key=portable(name,dir);
    const canon=key.normalize('NFC').toLowerCase();
    requireThat(!seen.has(canon),'ZIP 含重复或大小写冲突文件 '+key);
    seen.add(canon);
    total+=bytes;
    requireThat(packed<=(isSource?512:256)*MiB&&bytes<=(isSource?512:256)*MiB&&total<=(isSource?3072:1024)*MiB&&((dir&&bytes===0)||(!dir&&bytes>0)),'ZIP 空文件或展开大小超限 '+key);
    const h=read(off,30);
    requireThat(h.readUInt32LE(0)===0x04034b50&&h.readUInt16LE(6)===flags&&h.readUInt16LE(8)===method
      &&h.readUInt16LE(26)===namesize&&read(off+30,namesize).equals(raw),'ZIP 头与目录不一致 '+key);
    if(!(flags&8))requireThat(h.readUInt32LE(14)===crc&&h.readUInt32LE(18)===packed&&h.readUInt32LE(22)===bytes,'ZIP 文件校验字段不一致 '+key);
    const start=off+30+namesize+h.readUInt16LE(28);
    requireThat(start+packed<=cd,'ZIP 数据越过目录 '+key);
    ranges.push([off,start+packed]);
    if(!dir){
      if(isSource) requireThat(/\.(?:js|mjs|cjs|ts|py|ps1|cs|rs|kt|jsx|jsxinc|java|json|jsonl|toml|lock|tsx|yaml|yml|txt|md|csv|tsv|html|css|pdf|sha256|gz|psd|psb|cmo3|can3|moc3|png|jpe?g|wav|mp3|ogg|mp4|obj|mtl|glb|gltf|blend)$/i.test(key),'制作源件包只收录可读源码、素材和说明 '+key);
      else requireThat(/\.(?:json|moc3|png|jpe?g|wav|mp3|ogg|txt|md)$/i.test(key),'运行包中存在不支持的附件 '+key);
      if(key.toLowerCase().endsWith('.json'))requireThat(bytes<=(isSource?128:32)*MiB,'单个 JSON 文件过大');
      entries.set(key,()=>{
        const data=read(start,packed);
        const file=method===8?inflateRawSync(data,{maxOutputLength:bytes}):data;
        requireThat(file.length===bytes&&crc32(file)===crc,'ZIP 解压长度或 CRC 校验失败 '+key);
        return file;
      });
    }else requireThat(kind!==0x8000,'目录项被标记为文件 '+key);
    p+=46+namesize+ex+comment;
  }
  ranges.sort((a,b)=>a[0]-b[0]);
  requireThat(p===len&&ranges[0][0]===0&&ranges.every((r,i)=>!i||r[0]>=ranges[i-1][1]),'ZIP 目录或条目范围无效');
  return entries;
}

// Validate full IDAT stream and row sizes without rasterizing or drawing new images.
function inspectPng(b,key,preview=false){
  requireThat(b.toString('hex',0,8)==='89504e470d0a1a0a'&&ascii(b,12)==='IHDR'&&b.readUInt32BE(8)===13,'纹理 PNG 头损坏 '+key);
  const width=b.readUInt32BE(16),height=b.readUInt32BE(20),color=b[25],channels=({0:1,2:3,3:1,4:2,6:4})[color];
  requireThat(width&&height&&(preview?(width*height<=100_000_000):(width<=16384&&height<=16384&&width*height<=67108864))&&b[24]===8&&channels&&b[26]===0&&b[27]===0&&b[28]===0,(preview?'整装图须为标准非交错 8 位 PNG，最大 1 亿像素 ':'纹理须为标准非交错 8 位 PNG，最大 64M 像素 ')+key);
  let p=8,ended=false,palette=false;const stream=[];
  while(p<b.length){
    requireThat(p+12<=b.length,'PNG 块头截断 '+key);
    const len=b.readUInt32BE(p),t=ascii(b,p+4),end=p+len+12;
    requireThat(end<=b.length&&crc32(b.subarray(p+4,end-4))===b.readUInt32BE(end-4),'PNG 块损坏 '+key);
    if(t==='IDAT'){requireThat(stream.length<65536,'PNG 数据块过多');stream.push(b.subarray(p+8,end-4))}
    if(t==='PLTE')palette=true;
    if(t==='IEND'){requireThat(end===b.length&&len===0,'PNG 结尾异常');ended=true}
    p=end;
  }
  requireThat(ended&&stream.length&&(palette||color!==3),'PNG 数据不完整 '+key);
  const row=width*channels+1,bytes=height*row;
  const decoded=inflateSync(Buffer.concat(stream),{maxOutputLength:bytes,chunkSize:Math.max(64,bytes+1)});
  requireThat(decoded.length===bytes,'PNG 扫描线不完整 '+key);
  for(let offset=0;offset<bytes;offset+=row)requireThat(decoded[offset]<=4,'PNG 行滤镜无效 '+key);
  return preview?decoded:{width,height};
}
function motion(c,checkId,file){
  const m=c.Meta;
  requireThat(c.Version===3&&m&&Number.isFinite(m.Fps)&&m.Fps>0&&Number.isFinite(m.Duration)&&m.Duration>0
    &&nonempty(c.Curves,'动作曲线').length===m.CurveCount,'动作元数据错误 '+file);
  let count=0,points=0;
  for(const curve of c.Curves){
    requireThat(['Parameter','PartOpacity','Model'].includes(curve.Target),'未知动作目标 '+file);
    if(curve.Target==='Parameter')checkId(curve.Id,file);
    const s=nonempty(curve.Segments,file);
    requireThat(s.length>=2&&s.every(Number.isFinite)&&s[0]>=0&&s[0]<=m.Duration,'动作曲线起点或数值异常 '+file);
    let j=2,t=s[0];points++;
    while(j<s.length){
      const type=s[j++],n=type===1?3:1;
      requireThat([0,1,2,3].includes(type)&&j+2*n<=s.length,'动作曲线编码无效 '+file);
      j+=2*n;count++;points+=n;
      const next=s[j-2];
      requireThat(next>t&&next<=m.Duration+1e-4,'动作结束点时序无效 '+file);t=next;
    }
  }
  requireThat(count===m.TotalSegmentCount&&points===m.TotalPointCount,'动作分段或控制点与元数据不符 '+file);
}
function physics(def,checkId){
  const g=nonempty(def.PhysicsSettings,'物理组');
  let inputs=0,outputs=0,vertices=0;
  for(const p of g){
    const a=nonempty(p.Input,'物理输入'),b=nonempty(p.Output,'物理输出'),c=nonempty(p.Vertices,'物理质点');
    inputs+=a.length;outputs+=b.length;vertices+=c.length;
    for(const item of a)checkId(item.Source?.Id,'物理输入');
    for(const item of b) {
      checkId(item.Destination?.Id,'物理输出');
      requireThat(Number.isInteger(item.VertexIndex)&&item.VertexIndex>=1&&item.VertexIndex<c.length,'物理质点索引异常 '+p.Id);
    }
  }
  requireThat(def.Version===3&&def.Meta?.PhysicsSettingCount===g.length&&def.Meta.TotalInputCount===inputs
    &&def.Meta.TotalOutputCount===outputs&&def.Meta.VertexCount===vertices,'物理设置与计数不符');
  return g.length;
}


// ScreenButton is a one-based slot. -1 keeps the keyboard binding without a button.
export function checkScreenButtons(hotkeys){
  const notes=[],buttons=new Set();
  for(const [i,h] of hotkeys.entries()){
    const n=h?.Triggers?.ScreenButton;
    if(n===-1)continue;
    requireThat(Number.isInteger(n)&&n>=1&&n<=8,
      '屏幕热键位置越界，热键 #'+(i+1)+' 的 Triggers.ScreenButton 应为 -1（不显示）或整数 1 至 8');
    if(buttons.has(n))notes.push('重叠屏幕按钮 '+n);
    buttons.add(n);
  }
  return notes;
}

function runtime(src){
  const files=zipEntries(src),all=[...files.keys()].sort(),tree=new Map();
  function unique(ext){
    const choices=all.filter(f=>f.toLowerCase().endsWith(ext));
    requireThat(choices.length===1,'运行包应包含唯一的 '+ext);return choices[0];
  }
  const model=unique('.model3.json'),vts=unique('.vtube.json'),moc=unique('.moc3');
  const base=path.posix.dirname(model),prefix=base==='.'?'':base+'/';
  requireThat(!base.includes('/')&&all.every(p=>p.startsWith(prefix))&&vts===model.replace(/\.model3\.json$/i,'.vtube.json'),'模型与同名 VTS 配置须位于同一个交付目录');
  const used=new Set([model,vts]);
  function resolve(file,pattern){
    const k=prefix+portable(file);
    requireThat(pattern.test(k)&&files.has(k),'引用缺失或扩展名不符 '+k);
    used.add(k);return k;
  }
  function data(k){
    requireThat(!tree.has(k),'重复引用资源 '+k);
    const b=files.get(k)();tree.set(k,sha(b));return b;
  }
  const parsed=new Map();
  function json(k){
    if(!parsed.has(k)){
      const j=JSON.parse(utf8.decode(data(k)));
      requireThat(j&&!Array.isArray(j)&&typeof j==='object','配置不是 JSON 对象 '+k);
      parsed.set(k,j);
    }
    return parsed.get(k);
  }
  const modelInfo=json(model),ref=modelInfo.FileReferences,settings=json(vts),vref=settings.FileReferences;
  requireThat(modelInfo.Version===3&&ref&&resolve(ref.Moc,/\.moc3$/i)===moc,'模型清单版本或绑定文件不匹配');
  requireThat(vref&&resolve(vref.Model,/\.model3\.json$/i)===model,'VTS 配置未连接同一模型');
  if(vref.Icon){
    const k=resolve(vref.Icon,/\.(png|jpe?g)$/i),b=data(k);
    if(/\.png$/i.test(k))inspectPng(b,k);
    else requireThat(b.length>128&&b.readUInt16BE(0)===0xffd8&&b.readUInt16BE(b.length-2)===0xffd9,'VTS 头像 JPEG 头尾异常');
  }
  const mocData=data(moc),mocMeta=mocHeader(mocData);
  const cdi=json(resolve(ref.DisplayInfo,/\.cdi3\.json$/i));
  requireThat(cdi.Version===3,'需要对应版本的 CDI 参数清单');
  const ids=new Set();
  for(const item of nonempty(cdi.Parameters,'CDI 参数')){
    const id=item.Id;
    requireThat(typeof id==='string'&&id.length>0&&id.length<256&&!id.includes('\0')&&!ids.has(id),'CDI 参数 ID 无效或重复');
    requireThat(mocData.includes(Buffer.from(id+'\0')),'MOC 内找不到 CDI 参数名称 '+id);
    ids.add(id);
  }
  const checkId=(id,where)=>requireThat(ids.has(id),where+' 引用了清单外的参数 '+String(id));
  for(const group of modelInfo.Groups??[])if(group.Target==='Parameter')for(const id of group.Ids)checkId(id,'模型参数组');
  const tex=nonempty(ref.Textures,'纹理图集');
  const dimensions=tex.map(t=>{const key=resolve(t,/\.png$/i);return inspectPng(data(key),key)});
  const physicsGroups=physics(json(resolve(ref.Physics,/\.physics3\.json$/i)),checkId);
  if(ref.Pose)json(resolve(ref.Pose,/\.pose3\.json$/i));
  if(ref.UserData)json(resolve(ref.UserData,/\.userdata3\.json$/i));
  const expressions=nonempty(ref.Expressions,'表情'),motions=nonempty(Object.values(ref.Motions??{}).flat(),'动作');
  const targets=new Map();
  function target(file,exp){
    const key=resolve(file,exp?/\.exp3\.json$/i:/\.motion3\.json$/i);
    const name=nameOf(key);
    requireThat(!targets.has(name)||targets.get(name)===key,'热键文件名不唯一 '+name);
    targets.set(name,key);return json(key);
  }
  for(const e of expressions){
    const exp=target(e.File,true);
    for(const p of nonempty(exp.Parameters,'表情参数')){
      checkId(p.Id,e.File);requireThat(Number.isFinite(p.Value),'表情参数值异常 '+e.File);
    }
  }
  for(const c of motions){
    motion(target(c.File,false),checkId,c.File);
    if(c.Sound)resolve(c.Sound,/\.(wav|mp3|ogg)$/i);
  }
  const mappings=nonempty(settings.ParameterSettings,'VTS 跟踪映射');
  for(const q of mappings){
    checkId(q.OutputLive2D,'VTS 跟踪');
    requireThat([q.InputRangeLower,q.InputRangeUpper,q.OutputRangeLower,q.OutputRangeUpper].every(Number.isFinite)
      &&q.InputRangeLower!==q.InputRangeUpper,'VTS 映射范围错误 '+q.OutputLive2D);
  }
  function hotkeyTarget(file,type){
    const pathName=portable(file),name=nameOf(pathName),kind=type==='TriggerAnimation'?/\.motion3\.json$/i:type==='ToggleExpression'?/\.exp3\.json$/i:/.+/;
    requireThat(kind.test(name)&&targets.has(name)&&(name===pathName||targets.get(name)===prefix+pathName),'VTS 热键引用未登记或类型不符 '+name);
  }
  if(vref.IdleAnimation)hotkeyTarget(vref.IdleAnimation,'TriggerAnimation');
  const hotkeys=nonempty(settings.Hotkeys,'VTS 热键');
  const notes=checkScreenButtons(hotkeys);
  for(const h of hotkeys){
    if(h.File||['TriggerAnimation','ToggleExpression'].includes(h.Action))hotkeyTarget(h.File,h.Action);
  }
  for(const k of all) {
    if(!tree.has(k))data(k);
    if(!used.has(k))notes.push('清单未引用 '+k);
  }
  const runtimeSha256=sha(JSON.stringify(all.map(k=>[k,tree.get(k)])));
  const summary={kind:'vtszip',bytes:src.size,sha256:src.hash(),files:all.length,model,modelSha256:tree.get(moc),runtimeSha256,
    mocVersion:mocMeta.version,parameters:ids.size,textures:tex.length,dimensions,physicsGroups,motions:motions.length,
    expressions:expressions.length,hotkeys:hotkeys.length,mapping:mappings.length,notes};
  return {summary,tree};
}


function rigData(v) {
  const params=v?.params??v?.parameters??v?.Parameters;
  const meshes=v?.meshes??v?.artMeshes??v?.ArtMeshes;
  const present=x=>typeof (x?.id??x?.Id)==='string'&&(x.id??x.Id).length>0;
  const coords=x=>Array.isArray(x)&&x.length>=6&&!(x.length%2)&&x.every(Number.isFinite);
  const seq=(x,n)=>Array.isArray(x)&&Array.isArray(x[0])?(x.every(row=>Array.isArray(row)&&row.length===n)?x.flat():null):x;
  if(!Array.isArray(params)||!params.length||!params.every(present)||!Array.isArray(meshes)||!meshes.length)return false;
  return meshes.every(x=>{
    const p=seq(x?.verts??x?.vertices,2),uv=seq(x?.uv??x?.uvs,2),tri=seq(x?.tri??x?.triangles??x?.indices,3);
    return present(x)&&coords(p)&&coords(uv)&&uv.length===p.length&&Array.isArray(tri)&&tri.length>=3&&tri.length%3===0
      &&tri.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/2);
  });
}
function archive(src){
  const files=zipEntries(src,true),entries=[],scripts=[],bindings=[];
  for(const key of [...files.keys()].sort()){
    const data=files.get(key)();
    entries.push({path:key,sha256:sha(data),bytes:data.length});
    if(/\.(?:py|js|cjs|mjs|ts|ps1|cs|rs|kt|jsx|java)$/i.test(key)&&data.length<=32*MiB){
      const text=utf8.decode(data);
      requireThat(!text.includes('\0'),'源码文件混入二进制数据 '+key);
      if(text.trim())scripts.push(key);
    }
    if(/\.json$/i.test(key)){
      const j=JSON.parse(utf8.decode(data));
      if(rigData(j))bindings.push(key);
    }
  }
  requireThat(scripts.length>0,'未找到可读制作脚本');
  requireThat(bindings.length>0,'未找到有效绑定 JSON，要求参数、网格 ID、顶点、UV 与三角索引');
  return {summary:{kind:'archive',bytes:src.size,sha256:src.hash(),files:entries.length,entries,scripts,bindings}};
}


// Validate the merged image saved inside the PSD against a native-resolution PNG.
// Decodes the stored preview only, not individual layer blending, effects or vector paths.
function unpackRow(line,row){
  let read=0,out=0;
  while(read<line.length){
    const control=line[read++];
    if(control===128)continue;
    if(control>128){
      const repeat=257-control;
      requireThat(read<line.length&&out+repeat<=row.length,'PSD RLE 重复段越界');
      row.fill(line[read++],out,out+repeat);out+=repeat;
    }else{
      const count=control+1;
      requireThat(read+count<=line.length&&out+count<=row.length,'PSD RLE 字节段越界');
      line.copy(row,out,read,read+count);out+=count;read+=count;
    }
  }
  requireThat(out===row.length,'PSD RLE 扫描行不完整');
}
export function verifyPsdPreview(psdFile,pngFile){
  return source(psdFile,src=>{
    const spec=layeredPSD(src),{width:w,height:h,channels,depth,compression,compositeOffset:at,hasMergedAlpha}=spec;
    requireThat(depth===8&&(hasMergedAlpha||channels===3)&&[0,1].includes(compression),
      '透明母稿需以 8 位 RGB、保留白底或合成透明通道、原始或 RLE 压缩另存 PSD/PSB 供逐像素核对');
    requireThat(w*h<=100_000_000&&fs.statSync(pngFile).size<=512*MiB,'PSD 合成核对限制为 1 亿像素和 512 MiB PNG');
    const input=fs.readFileSync(pngFile);
    requireThat(input.length>=33&&input.toString('hex',0,8)==='89504e470d0a1a0a'&&input.readUInt32BE(16)===w&&input.readUInt32BE(20)===h&&input[24]===8&&input[25]===6,
      '请从同一份分层母稿按原始尺寸导出 8 位 RGBA PNG，不要缩放或改色');
    // In-place undo PNG filters, one scanline per iteration. Keep row prefix bytes.
    const rgba=inspectPng(input,'PSD 同位整装',true),stride=w*4+1;
    for(let y=0;y<h;y++){
      const start=y*stride,filter=rgba[start];
      if(!filter)continue;
      for(let p=start+1;p<start+stride;p++){
        const left=p>start+4?rgba[p-4]:0,up=y?rgba[p-stride]:0;
        let predict;
        if(filter===1)predict=left;
        else if(filter===2)predict=up;
        else if(filter===3)predict=(left+up)>>1;
        else{
          const corner=y&&p>start+4?rgba[p-stride-4]:0;
          const dl=Math.abs(up-corner),du=Math.abs(left-corner),dc=Math.abs(left+up-2*corner);
          predict=dl<=du&&dl<=dc?left:du<=dc?up:corner;
        }
        rgba[p]=(rgba[p]+predict)&255;
      }
    }
    const start=at+2,field=spec.format==='PSB'?4:2;
    const table=compression?src.read(start,4*h*field):null;
    let pos=compression?start+channels*h*field:start;
    const row=Buffer.allocUnsafe(w);
    let foreground=0,alphaTotal=0,alphaMax=0;
    const total=[0,0],max=[0,0];
    for(let c=0;c<(hasMergedAlpha?4:3);c++){
      for(let y=0;y<h;y++){
        const len=table?table.readUIntBE((c*h+y)*field,field):w;
        const encoded=src.read(pos,len);pos+=len;
        if(table)unpackRow(encoded,row);else encoded.copy(row);
        for(let x=0,p=y*stride+1;x<w;x++,p+=4){
          const a=rgba[p+3];
          if(c===0&&a)foreground++;
          if(c===3){
            const delta=Math.abs(a-row[x]);
            alphaTotal+=delta;alphaMax=Math.max(alphaMax,delta);
          }else if(a||!hasMergedAlpha){
            const value=rgba[p+c];
            const matte=Math.abs(row[x]-Math.round(a*(value-255)/255+255));
            const straight=Math.round(Math.abs(row[x]-value)*a/255);
            total[0]+=matte;total[1]+=straight;
            max[0]=Math.max(max[0],matte);max[1]=Math.max(max[1],straight);
          }
        }
      }
    }
    const i=hasMergedAlpha&&max[1]<=2&&(max[0]>2||total[1]<total[0])?1:0;
    requireThat(alphaMax<=1&&max[i]<=2,'PSD 内嵌合成与整装 PNG 不一致，最大可见色差 '+max[i]+(hasMergedAlpha?'，最大透明度差 '+alphaMax:'')+'。请重开母稿后原位导出');
    requireThat(foreground>0&&foreground<w*h,'请导出带透明留白的整装 PNG');
    return {width:w,height:h,foreground,matte:i?'straight':'white',hasMergedAlpha,alphaMax:hasMergedAlpha?alphaMax:null,alphaMean:hasMergedAlpha?alphaTotal/(w*h):null,rgbMax:max[i],rgbMean:total[i]/(foreground*3)};
  })
}

