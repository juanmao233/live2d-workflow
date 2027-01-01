import fs from 'node:fs';
import {PNG} from 'pngjs';

// 只在给定区域内测黑线，不推测遮挡或归属。输出完整原图坐标。
export function scanInk(file, box, step=50) {
 const input=fs.readFileSync(file);
 if(input.length<33 || input.length>64*1024*1024 || input.readUInt32BE(16)*input.readUInt32BE(20)>32000000)
  throw Error('只支持不超过 3200 万像素的 PNG 线稿小样');
 const {width:w,height:h,data}=PNG.sync.read(input);
 const [left,top,right,bottom]=box??[0,0,w,h];
 if(![left,top,right,bottom,step].every(Number.isSafeInteger)||left<0||top<0||right>w||bottom>h||right<=left||bottom<=top||step<1||Math.ceil((bottom-top)/step)>300)
  throw Error('请检查裁框和步长，最多扫描 300 行');
 const rows=[];
 for(let y=top;y<bottom;y+=step){
  const hits=[];
  let start=-1;
  for(let x=left;x<=right;x++){
   const i=(w*y+x)*4;
   const dark=x<right && (765-data[i]-data[i+1]-data[i+2])*data[i+3]>3*72*255;
   if(dark&&start<0)start=x;
   if(!dark&&start>=0){hits.push((start+x-1)/2);start=-1}
  }
  if(hits.length>160)throw Error('交点过密，请缩小裁框或换白底黑线小样');
  rows.push([y,...hits]);
 }
 return {width:w,height:h,rows,note:'每行是 [y, 黑线中心 x…]，归属和被遮挡的边需另行确认。'};
}
