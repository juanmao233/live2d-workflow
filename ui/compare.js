'use strict';
const $=s=>document.querySelector(s), view=$('#view'), slider=$('#slider'), meta=$('#meta');
const images={}, revision={A:0,B:0}, emptyLabel=meta.textContent;
function redraw(value=50){
  const {A,B}=images, both=A&&B;
  const aligned=both&&A.w*B.h===B.w*A.h;
  const warn=both&&!aligned;
  slider.disabled=!aligned;
  $('#onlyA').disabled=!A; $('#onlyB').disabled=!B;
  slider.value=!A?100:!B?0:warn?(value<50?0:100):value;
  const right=Number(slider.value), split=100-right;
  view.style.setProperty('--pos',right+'%');
  $('.blank').hidden=!!(A||B);
  $('#before').hidden=!A||!split;
  $('#after').hidden=!B||!right;
  $('.divider').hidden=!aligned||!right||!split;
  // Clip both views so that transparent pixels show the comparison background, never the opposite image.
  $('#before').style.clipPath='inset(0 0 0 '+right+'%)';
  $('#after').style.clipPath='inset(0 '+split+'% 0 0)';
  const sizes=Object.entries(images).sort().map(([k,f])=>k+'　'+f.w+' × '+f.h).join('　/　');
  meta.textContent=!sizes?emptyLabel:sizes+(warn?'　画幅比例不同，仅可切换。请按同一画布导出。':both?'　请自行确认相机与裁切一致。':'　请添加另一张图。');
}
async function choose(key,file){
  if(!file)return;
  const token=++revision[key];
  if(!['image/png','image/jpeg'].includes(file.type)){meta.textContent='请选择 PNG 或 JPEG 文件。';return}
  const url=URL.createObjectURL(file), im=new Image();
  try{
    im.src=url;await im.decode();
    if(revision[key]!==token){URL.revokeObjectURL(url);return}
    if(images[key])URL.revokeObjectURL(images[key].url);
    images[key]={url,w:im.naturalWidth,h:im.naturalHeight};
    $('#'+key).src=url;
    redraw();
  }catch{URL.revokeObjectURL(url);if(revision[key]===token)meta.textContent='无法读取这张图片。请检查格式与文件大小。'}
}
for(const k of ['A','B'])$('#in'+k).onchange=e=>{choose(k,e.target.files[0]);e.target.value=''};
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>e.preventDefault());
view.ondragover=()=>view.classList.add('over');
view.ondragleave=()=>view.classList.remove('over');
view.ondrop=e=>{
  e.preventDefault();view.classList.remove('over');
  const files=e.dataTransfer.files;
  if(files.length>2){meta.textContent='请一次拖入一至两张图片。';return}
  if(files.length===2){choose('A',files[0]);choose('B',files[1])}
  else choose(images.A?'B':'A',files[0]);
};
function slide(e){
  const rect=view.getBoundingClientRect();
  redraw(Math.round(Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))*100));
}
view.onpointerdown=e=>{
  if(slider.disabled||e.button!==0)return;
  view.setPointerCapture(e.pointerId);slide(e)
};
view.onpointermove=e=>{if(view.hasPointerCapture(e.pointerId)&&!slider.disabled)slide(e)};
view.ondragstart=e=>e.preventDefault();
slider.oninput=()=>redraw(slider.value);
$('#onlyA').onclick=()=>redraw(0);$('#onlyB').onclick=()=>redraw(100);
$('#dark').onclick=e=>e.target.textContent=view.classList.toggle('dim')?'浅底':'深底';
$('#clear').onclick=()=>{
  for(const k of ['A','B']){
    revision[k]++;$('#'+k).removeAttribute('src');
    if(images[k])URL.revokeObjectURL(images[k].url);delete images[k];
  }
  redraw();
};
$('#export').onclick=()=>{
  const msg=$('#finding').value.trim();
  if(!msg){$('#finding').focus();return}
  const data=['关掉刘海 · 观察记录',new Date().toLocaleDateString(),meta.textContent,'',msg,'','此笔记只供审阅，未改变项目验收状态。'].join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/plain;charset=utf-8'}));a.download='遮挡与造型观察.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
