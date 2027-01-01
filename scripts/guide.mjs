// Generate an offline reading copy from the same text and evidence contract used by the CLI.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {MANUAL,book,stages,checks} from '../lib/contract.mjs';
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rich=s=>escape(s).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>');
const chapters=fs.readFileSync(path.join(MANUAL,book),'utf8').split(/^## /m).slice(1);
const pad=i=>String(i).padStart(2,'0');
const stageRows=stages.map((s,i)=>'<details><summary><b>G'+pad(i)+'</b>　'+escape(s.title)+'</summary><p>'+rich(s.description)+'</p><p>提交　'+s.required.map(a=>'<code>'+escape(a.key)+'</code>').join(' ')+'</p><p>检查　'+(s.checks.map(a=>a.id).join('、')||'按本步的实件和独立判断复核')+'</p></details>').join('\n');
let count=0;
const index=[],body=chapters.map(c=>{
 const [head,...lines]=c.trim().split(/\r?\n/),id=head.slice(0,2),title=head.split('　').at(-1);
 index.push('<a href="#p'+id+'">'+id+'　'+escape(title)+'</a>');
 const parts=lines.filter(x=>x.trim()).map(s=>{
  if(s.startsWith('- [ ] ')){
   const n=pad(++count);
   assert.equal(s.slice(6).trim(),checks[n],n);
   const i=stages.findIndex(t=>t.checks.some(a=>a.id===n));
   return '<label><input type="checkbox" value="'+n+'"><b>'+n+' / G'+pad(i)+'</b><span>'+rich(checks[n])+'</span></label>';
  }
  return s.startsWith('> ')?'<blockquote>'+rich(s.slice(2))+'</blockquote>':'<p>'+rich(s)+'</p>';
 });
 return '<section id="p'+id+'"><small>'+escape(head.slice(0,-title.length))+'</small><h2>'+escape(title)+'</h2>'+parts.join('\n')+'</section>';
}).join('\n');
assert.equal(count,45);assert.equal(chapters.length,15);
const out=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>三道工序 · 制作与自查</title><link rel="stylesheet" href="../ui/learn.css"><script defer src="../ui/checks.js"></script>
<style>
header{position:sticky;top:0;background:var(--paper);z-index:1}
.layout{display:grid;grid-template-columns:290px minmax(0,1fr);gap:5%}
aside{align-self:start;position:sticky;top:96px;max-height:calc(100vh - 110px);overflow:auto;font-size:14px;padding:14px 10px 12px 0}
aside a{display:block;padding:4px 0;color:var(--ink)}section{scroll-margin-top:85px;border-bottom:1px solid var(--hair);padding:36px 0}
blockquote{margin:20px 0;border-left:3px solid #b17b67;padding:12px 20px;background:#f2ece6}
label{display:flex;gap:12px;align-items:baseline;padding:9px 0;cursor:pointer}
label b, summary b, section small{font:600 14px/1.6 system-ui;color:var(--wine);white-space:nowrap}
label:has(:checked){background:#edf1e9}input{accent-color:var(--wine)}
summary{cursor:pointer}details{border-top:1px solid var(--hair);padding:9px 0}
@media(max-width:900px){.layout{display:block}aside{position:static;max-height:unset}section{scroll-margin-top:120px}}
@media print{aside{display:none}.layout{display:block}section{break-before:page;border:none}}
</style></head><body><main>
<header><a class="brand" href="../00_从这里开始.html">← 三道工序</a><nav><a href="#map">14 阶段</a><strong id="counter">0 / 45</strong><button id="export">导出自查表</button></nav></header>
<div class="layout"><aside><a href="../00_从这里开始.html#contact">苔吟工作室 · 教学与交流 ↗</a><a href="#map">01　立项到签收</a>${index.join('\n')}</aside><div>
<section id="map"><small>01　/　制作与自查　·　流程 1.2 候选</small><h2>三道工序如何拆成 14 个阶段</h2>
<p>展开阶段查看要交的文件键。手册沿用白山茶章节编号，每个勾选项标明检查编号和执行阶段。部分首件需要实件复核，未单列检查编号。</p>
<blockquote>本页勾选只作临时笔记，关闭前请导出。正式验收从项目内的审片页查看。<a href="自动验收操作.md">操作手册</a>　<a href="04_钢笔勾线与分层平涂.md">第四讲钢笔跟做</a>　<a href="03_新角色模板/00_新角色制作任务书.md">新角色模板</a></blockquote>
${stageRows}</section>${body}</div></div></main></body></html>\n`;
const file=path.join(MANUAL,'00_三道工序制作与验收.html');
if(process.argv.includes('--check'))assert.ok(fs.readFileSync(file,'utf8')===out,'手册与流程有出入，请运行 npm run guide');
else fs.writeFileSync(file,out);
