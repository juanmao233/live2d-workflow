'use strict';
const items=[...document.querySelectorAll('input[type=checkbox]')];
function show(){document.querySelector('#counter').textContent=items.filter(i=>i.checked).length+' / '+items.length}
document.addEventListener('change',show);
window.addEventListener('pageshow',show);
document.querySelector('#export').onclick=()=>{
 const list=items.map(i=>'- ['+(i.checked?'x':' ')+'] '+i.parentElement.querySelector('b').textContent+'　'+i.parentElement.querySelector('span').textContent);
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['# 三道工序 · 个人自查记录\n\n独立笔记，项目验收以正式审片记录为准。\n\n'+list.join('\n')],{type:'text/markdown;charset=utf-8'}));
 a.download='三道工序自查.md';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
