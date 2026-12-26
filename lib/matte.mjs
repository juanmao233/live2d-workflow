// The three inputs must be independent, opaque Core renders, never user-supplied mattes.
import {PNG} from 'pngjs';
import {need} from './state.mjs';

const background=[247,243,239]; // CorePlayer's original f7f3ef
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
// Match the offline two-background measurement (numpy.rint, ties to even).
function nearest(v){
 const k=Math.floor(v);
 return v-k===.5?k+(k%2):Math.round(v)
}
function pixels(bytes,w,h,label){
 const p=PNG.sync.read(bytes,{checkCRC:true});
 need(p.width===w&&p.height===h&&p.data.length===w*h*4,label+' 默认帧尺寸与实模机位不一致');
 for(let i=3;i<p.data.length;i+=4)need(p.data[i]===255,label+' 默认帧必须使用不透明底色');
 return p.data
}

export function recoverNeutral({black,white,matte},width,height){
 need(Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0,'默认帧尺寸无效');
 const b=pixels(black,width,height,'黑底'),w=pixels(white,width,height,'白底'),m=pixels(matte,width,height,'浅底');
 const out=Buffer.allocUnsafe(b.length);
 let foreground=false,backgroundSignal=false;
 // Before byte rounding and clipping, each channel has the same transmitted
 // background amount D = (1-alpha)*255, plus a channel-specific foreground.
 // Compare ALL three pairs, retaining one-sided bounds at saturated values.
 // Two byte levels cover separate blend and final resample rounding. The fixed
 // 2x Lanczos resolve can undershoot or overshoot at silhouettes, so only clamp
 // alpha after checking that all three renders admit one common D.
 for(let i=0;i<b.length;i+=4){
  let lo=-64,hi=319,total=0;
  for(let c=0;c<3;c++){
   const B=b[i+c],W=w[i+c],M=m[i+c],t=background[c]/255;
   total+=W-B;
   if(B<255&&W>0)lo=Math.max(lo,W-B-2);
   if(B>0&&W<255)hi=Math.min(hi,W-B+2);
   if(B<255&&M>0)lo=Math.max(lo,(M-B-2)/t);
   if(B>0&&M<255)hi=Math.min(hi,(M-B+2)/t);
   if(M<255&&W>0)lo=Math.max(lo,(W-M-2)/(1-t));
   if(M>0&&W<255)hi=Math.min(hi,(W-M+2)/(1-t));
  }
  if(lo>hi+1e-8)throw Error('黑白底与浅底通道不一致，像素 '+((i/4)%width)+','+Math.floor(i/4/width));
  const a=clamp(1-(total/3)/255,0,1),divisor=Math.max(a,.01);
  for(let c=0;c<3;c++)out[i+c]=clamp(nearest(b[i+c]/divisor),0,255);
  out[i+3]=nearest(255*a);
  if(out[i+3]>0)foreground=true;
  if(out[i+3]<255)backgroundSignal=true;
 }
 need(foreground&&backgroundSignal,'默认帧缺少可辨认的前景或背景透射信号');
 return PNG.sync.write({width,height,data:out})
}
