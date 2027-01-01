// 复用原项目的三次曲线拟合、连续轮廓和渐细笔画算法。坐标为 [锚点, 出柄, 入柄]。
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],mul=(a,t)=>[a[0]*t,a[1]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],len=a=>Math.hypot(...a),dist=(a,b)=>len(sub(a,b)),unit=v=>mul(v,1/(len(v)||1)),normal=v=>[-v[1],v[0]];
const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
function cubic(a,b,c,h,t){let A=mix(a,b,t),B=mix(b,c,t),C=mix(c,h,t);return mix(mix(A,B,t),mix(B,C,t),t);}
function curveFit(p,eps){
 const out=[];
 function fit(a,b,u,v,depth=0){
 const first=p[a],last=p[b];let seg=dist(first,last);
 if (b-a<=1||depth>30){out.push([first,add(first,mul(u,seg/3)),add(last,mul(v,seg/3)),last]);return;}
 let c=[0],length=0;
 for(let i=a+1;i<=b;i++){length+=dist(p[i-1],p[i]);c.push(length)}
 if(length<1e-6)return;
 let uu=0,uv=0,vv=0,x=0,y=0;
 for(let j=1;j<b-a;j++){
 let t=c[j]/length,s=1-t,k=3*t*s*s,m=3*t*t*s;
 let r=sub(p[j+a],add(mul(first,s*s*s+k),mul(last,t*t*t+m)));
 uu+=k*k;uv+=k*m*dot(u,v);vv+=m*m;x+=k*dot(u,r);y+=m*dot(v,r);
 }
 const det=uu*vv-uv*uv;let l=(x*vv-y*uv)/det,r=(y*uu-x*uv)/det;
 if(!(l>0.001&&r>0.001&&l<length*1.2&&r<length*1.2))l=r=seg/3;
 const handle1=add(first,mul(u,l)),handle2=add(last,mul(v,r));
 let maxerr=0,cut=0;
 for(let i=1;i<b-a;i++){let t=c[i]/length;let k=dist(cubic(first,handle1,handle2,last,t),p[a+i]);if(k>maxerr){cut=i+a;maxerr=k;}}
 if(maxerr<=eps){out.push([first,handle1,handle2,last]);return}
 let left=unit(sub(p[cut-1],p[cut])),right=unit(sub(p[cut+1],p[cut]));
 if(dot(left,right)<-0.50){left=unit(sub(left,right));right=mul(left,-1)}
 fit(a,cut,u,left,depth+1);fit(cut,b,right,v,depth+1);
 }
 let q=p.length-1;
 if(q>0)fit(0,q,unit(sub(p[1],p[0])),unit(sub(p[q-1],p[q])));
 return out;
}
function calibrate(pts,arc,w,close){return pts.map((p,i)=>w(arc[i]/(arc.at(-1)||1)))}

function inkBand(Q,width,taper,loop=false){
 let A=Q.p,pts=[A[0][0]],arc=[0],l=0;
 for(let i=1;i<A.length;i++){
  let a=A[i-1][0],b=A[i-1][1],c=A[i][2],h=A[i][0];
  let n=Math.max(5,Math.ceil((dist(a,b)+dist(b,c)+dist(c,h))/.66));
  for(let j=1;j<=n;j++){let p=cubic(a,b,c,h,j/n),s=dist(pts.at(-1),p);if(s>.0001){l+=s;pts.push(p);arc.push(l);}}
 }
 let t=taper||[1,1];
 if(t.length<2)t=[1,1]
 function scale(a){
 let k=a*(t.length-1),j=Math.min(t.length-2,Math.floor(k)),u=k-j;
 let v0=t[Math.max(0,j-1)],v1=t[j],v2=t[j+1],v3=t[Math.min(j+2,t.length-1)];
 let z=v1+0.5*u*((v2-v0)+u*((2*v0-5*v1+4*v2-v3)+u*(3*v1-3*v2+v3-v0)));
 return Math.max(.008,z)*width/2
 }
 const hi=[],lo=[],rad=calibrate(pts,arc,scale,loop);
 for(let i=0;i<pts.length;i++){
  let n=normal(unit(sub(pts[Math.min(pts.length-1,i+1)],pts[Math.max(0,i-1)])));
  let r=rad[i];hi.push(add(pts[i],mul(n,r)));lo.push(sub(pts[i],mul(n,r)));
 }
 if(loop){
 let norm=normal(unit(sub(pts[1],pts.at(-2)))),r=(rad[0]+rad.at(-1))*.5;
 hi[0]=hi[hi.length-1]=add(pts[0],mul(norm,r));
 lo[0]=lo[lo.length-1]=sub(pts[0],mul(norm,r));
 function closeFit(a){let h=Math.floor(a.length/2),curves=curveFit(a.slice(0,h+1),.062).concat(curveFit(a.slice(h),.062));
 let area=0;for(let j=1;j<a.length;j++)area+=a[j][0]*a[j-1][1]-a[j][1]*a[j-1][0];
 return {area:Math.abs(area),p:curves.map((v,i)=>[v[0],v[1],curves[(i+curves.length-1)%curves.length][2]]),closed:true}}
 let loops=[closeFit(hi),closeFit(lo)].sort((a,b)=>b.area-a.area);
 loops[1].sub=true;return loops;
 }
 let curves=curveFit(hi,.075),back=curveFit(lo.reverse(),.075);
 function cap(start,end){let v=mul(normal(sub(end,start)),.664);return [start,add(start,v),add(end,v),end]}
 let all=curves.concat([cap(hi.at(-1),lo[0])],back,[cap(lo.at(-1),hi[0])]);
 return all.map((v,i)=>[v[0],v[1],all[(i+all.length-1)%all.length][2]]);
}
function contour(x,width,taper){
 if(!width)return [];
 if(!x.closed)throw Error("Must be closed");
 const p=x.p,n=p.length;let cuts=[],sums=[0];
 for(let j=0;j<n;j++){
  let [a,b,c]=p[j],u=unit(sub(a,dist(a,c)<.001?p[(j+n-1)%n][0]:c)),v=unit(sub(dist(a,b)<.001?p[(j+1)%n][0]:b,a));
  if(dot(u,v)<.68||j===0)cuts.push(j);
  sums.push(sums.at(-1)+dist(a,p[(j+1)%n][0]));
 }
 cuts.push(n);
 let pieces=[];
 for(let j=1;j<cuts.length;j++){
  let start=cuts[j-1],end=cuts[j],part=p.concat([p[0]]).slice(start,end+1);
  if(part.length<2||sums[end]-sums[start]<.01)continue;
  let t=[1,1];
  if(taper?.length>1){
   t=Array.from({length:12},(_,i)=>{let z=(sums[start]+(sums[end]-sums[start])*i/11)/sums[n]*(taper.length-1),k=Math.min(Math.floor(z),taper.length-2);return taper[k]+(taper[k+1]-taper[k])*(z-k)});
  }
  if(cuts.length===2 && dot(unit(sub(p[0][0],p[0][2])),unit(sub(p[0][1],p[0][0])))>.75){
 return inkBand({p:part},width,t,true)
 }
 if(cuts.length===2&&part.length>2){
 let cut=Math.max(1,Math.floor(part.length/2)),mid=cut/(part.length-1);
 function samples(x,y){return Array.from({length:9},(_,i)=>{let z=(x+(y-x)*i/8)*(t.length-1),u=Math.min(t.length-2,Math.floor(z));return t[u]+(t[u+1]-t[u])*(z-u)})}
 for(let [ps,f,j]of [[part.slice(0,cut+1),0,mid],[part.slice(cut),mid,1]])pieces.push({p:inkBand({p:ps},width,samples(f,j)),closed:true});
 }else pieces.push({p:inkBand({p:part},width,t),closed:true});
 }
 return pieces;
}

export {inkBand,contour};
