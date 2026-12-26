// Offline, read-only report. Project text never enters script or style.
import { createHash } from 'node:crypto';

const states = { pending: '待开始', active: '进行中', blocked: '需返修', review: '待复核', passed: '已通过' };
const roles = { standing: '立绘', portrait: '头像', flat: '平涂', paint: '精修', neutral: '复位', other: '参考' };
const asText = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
const escape = v => asText(v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const array = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
const lines = v => Array.isArray(v) ? v.map(asText).filter(Boolean) : [];
const state = v => typeof v === 'string' && Object.hasOwn(states, v) ? v : 'pending';
const role = v => typeof v === 'string' && Object.hasOwn(roles, v) ? v : 'other';
const num = n => String(n).padStart(2, '0');

function stamp(value) {
  const date = new Date(asText(value));
  if (!Number.isFinite(date.getTime())) return '时间未记录';
  return `${date.getFullYear()}.${num(date.getMonth()+1)}.${num(date.getDate())} ${num(date.getHours())}:${num(date.getMinutes())}`;
}

// Treat a link as an untrusted relative filename. Do not permit URL schemes,
// UNC paths, double encoding, control characters, or parent escapes.
function local(value, image = false) {
  if (typeof value !== 'string' || !value || value !== value.trim()) return '';
  const normalized = value.replaceAll('\\', '/').replace(/^(\.\/)+/, '');
  const prefix = !image && normalized.startsWith('../../manual/') ? '../../manual/' : '';
  const names = normalized.slice(prefix.length).split('/');
  const result = [];
  for (const literal of names) {
    if (!literal) return '';
    let part;
    try { part = decodeURIComponent(literal); } catch { return ''; }
    if (!part || /[\\\/:\u0000-\u001f\u007f<>?"*|#%\u202a-\u202e\u2066-\u2069]/.test(part) ||
        /[.\s]$|^\s/.test(part) || /^(?:aux|nul|prn|con|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part)) return '';
    try { result.push(encodeURIComponent(part)); } catch { return ''; }
  }
  const tail = result.at(-1);
  if (image && !/\.(?:png|jpg|jpeg|webp)$/i.test(tail)) return '';
  if (!image && !/\.(?:png|jpg|jpeg|webp|mp4|mov|webm|wav|zip|psd|psb|moc3|cmo3|can3|obj|json|jsonl|txt|log|md|csv|tsv|gz|pdf|sha256|toml|yaml|yml)$/i.test(tail)
    && !(prefix && /\.html?$/i.test(tail))) return '';
  return prefix + result.join('/');
}

function fileLink(href, label) {
  const safe = local(href);
  const shown = escape(label || '查看文件');
  return safe
    ? `<a class="file-link" target="_blank" rel="noopener noreferrer" href="${escape(safe)}">${shown}<span aria-hidden="true">↗</span></a>`
    : `<span class="muted">${shown}（链接不可用）</span>`;
}

function stageDetail(stage, index, selected) {
  const status = state(stage.status);
  const checks = array(stage.checks);
  const required = array(stage.required);
  const files = array(stage.evidence);
  const notes = lines(stage.notes);
  const complete = checks.filter(item => item.ok === true).length;
  const intro = asText(stage.description);
  const title = asText(stage.title) || asText(stage.id) || '工序';
  const tab = checks.length ? 'checks' : 'files';
  const list = checks.map(item => `<li class="verification ${item.ok === true ? 'verified' : ''}">
    <span class="tick" aria-hidden="true">${item.ok === true ? '✓' : '·'}</span>
    <div><div class="check-text"><span class="check-code">${escape(item.id)}</span>${escape(item.label)}</div>
    ${asText(item.finding) ? `<p>${escape(item.finding)}</p>` : ''}
    <span class="sr-only">${item.ok === true ? '已通过' : '尚未通过'}</span></div></li>`).join('');
  const requiredKeys = new Set(required.map(r => r.key));
  const proof = required.map(item => {
    const found = files.filter(f => f.key === item.key);
    const kind = asText(item.kind);
    return `<li><div class="evidence-meta"><code>${escape(item.key)}</code>${kind ? `<span>${escape(kind)}</span>` : ''}</div>
      ${asText(item.description) ? `<p>${escape(item.description)}</p>` : ''}
      ${found.map(f => fileLink(f.href, f.label || f.key)).join('')}
      ${found.length ? '' : '<small>暂无可查看的文件</small>'}</li>`;
  }).join('');
  const extra = files.filter(f => !requiredKeys.has(f.key)).map(f => `<li>${fileLink(f.href, f.label || f.key)}</li>`).join('');
  return `<article class="stage" id="detail-${index}" data-stage-panel="${index}" ${selected ? '' : 'hidden'} aria-labelledby="title-${index}">
    <div class="stage-head">
      <div class="stage-meta"><div><b class="mono">G${num(index)}</b>${escape(stage.section)}</div><span class="state ${status}">${states[status]}</span></div>
      <h2 id="title-${index}">${escape(title)}</h2>
      ${intro ? `<p>${escape(intro)}</p>` : ''}
      ${notes.length ? `<div class="remarks"><strong>复核记录</strong>${notes.map(n => `<p>${escape(n)}</p>`).join('')}</div>` : ''}
    </div>
    <div class="section-tabs" role="group" aria-label="工序明细">
      <button type="button" data-view="checks" aria-pressed="${tab === 'checks'}" aria-controls="checks-${index}">验收项 <span>${complete}/${checks.length}</span></button>
      <button type="button" data-view="files" aria-pressed="${tab === 'files'}" aria-controls="files-${index}">证据要求 <span>${required.length}</span></button>
    </div>
    <div class="detail-body" data-view-content="checks" id="checks-${index}" ${tab === 'checks' ? '' : 'hidden'}>
      ${list ? `<ul>${list}</ul>` : '<p class="empty">本步按证据要求复核，未分配单独的表内编号。</p>'}
    </div>
    <div class="detail-body" data-view-content="files" id="files-${index}" ${tab === 'files' ? '' : 'hidden'}>
      ${proof || extra ? `<ul class="evidence">${proof}${extra}</ul>` : '<p class="empty">此步暂无登记的文件。</p>'}
    </div>
  </article>`;
}

function gallery(images) {
  const available = array(images).map(img => ({
    src: local(img.src, true), label: asText(img.label) || roles[role(img.role)], role: role(img.role)
  })).filter(img => img.src);
  if (!available.length) return `<section class="gallery"><h2 class="column-title">画面对照</h2><div class="no-image">
    <p><strong>尚无可显示的原画</strong><br>登记立绘或头像后，重新导出审片页。</p></div></section>`;
  const first = available.findIndex(i => i.role === 'standing');
  const a = first >= 0 ? first : Math.max(0, available.findIndex(i => i.role === 'portrait'));
  let b = -1;
  for (const type of ['neutral','paint','flat','other','portrait','standing']) {
    b = available.findLastIndex((img, i) => i !== a && img.role === type);
    if (b >= 0) break;
  }
  const many = b >= 0;
  const options = selected => available.map((img, i) => `<option value="${i}" data-src="${escape(img.src)}" ${i === selected ? 'selected' : ''}>${escape(img.label)}</option>`).join('');
  const pick = (name, index) => `<div class="pick"><label for="image-${name}">${name}</label>
    <select aria-label="画面 ${name}" id="image-${name}">${options(index)}</select>
    <a class="open-image" href="${escape(available[index].src)}" id="open-${name}" title="打开原尺寸画面 ${name}" aria-label="打开原尺寸画面 ${name}" target="_blank" rel="noopener noreferrer">↗</a></div>`;
  const pane = (name, index) => `<div class="pane" data-side="${name}"><img class="art" id="image-view-${name}" alt="${escape(available[index].label)}" src="${escape(available[index].src)}">
    <span class="pane-id">${name}</span><span class="load-error" hidden>无法读取此文件</span></div>`;
  return `<section class="gallery" aria-label="原画与候选对照">
    <div class="gallery-top"><h2>画面对照</h2>
      ${many ? `<div class="modes" role="group" aria-label="显示方式">
        <button type="button" data-mode="single" aria-pressed="true">单图</button>
        <button type="button" data-mode="pair" aria-pressed="false">并排</button>
        <button type="button" data-mode="wipe" aria-pressed="false" disabled>滑动</button></div>` : ''}
    </div>
    <div class="picks">${pick('A',a)}${many ? pick('B',b) : ''}</div>
    <div id="viewer" data-mode="single">
      ${pane('A',a)}${many ? pane('B',b) : ''}
      ${many ? '<div class="wipe-line" aria-hidden="true"><b>↔</b></div><input id="wipe" type="range" min="0" max="100" value="50" aria-label="对照分界位置">' : ''}
    </div>
    <div class="gallery-foot"><span id="view-hint" aria-live="polite">${many ? '点击 ↗ 查看原尺寸' : '仅有一张画面，后续可同位对照。'}</span>
    <button type="button" id="background" aria-pressed="false"><i aria-hidden="true"></i><span>深底</span></button></div>
  </section>`;
}

function logBlock(history, links, stageTitle) {
  const events = array(history).reverse();
  const files = array(links);
  const row = item => `<li class="event"><time>${escape(stamp(item.time))}</time>
    <div><b>${escape(item.event || '记录')}</b> <span>${escape(stageTitle.get(item.stage) || item.stage)}</span>
    ${asText(item.detail) ? `<p>${escape(item.detail)}</p>` : ''}</div></li>`;
  return `<div class="below"><section id="history">
    <h2>过程记录 <span class="count">${events.length}</span></h2>
    ${events.length ? `<ol>${events.slice(0,6).map(row).join('')}</ol>` : '<p class="empty">尚未记录操作。</p>'}
    ${events.length > 6 ? `<details><summary>更早的 ${events.length-6} 条记录</summary><ol>${events.slice(6).map(row).join('')}</ol></details>` : ''}
    </section><section id="links">
      <h2>工程文件 <span class="count">${files.length}</span></h2>
      ${files.length ? `<ul>${files.map(f => `<li>${fileLink(f.href, f.label)}</li>`).join('')}</ul>` : '<p class="empty">暂无登记的工程链接。</p>'}
    </section></div>`;
}

export function renderReport(data = {}) {
  data = data || {};
  const project = asText(data.project) || '未命名工程';
  const phase = asText(data.phase) || '等待登记';
  const stages = array(data.stages);
  const found = stages.findIndex(s => s.id === data.current);
  const selected = data.current === 'release' ? stages.length - 1 : Math.max(0,found);
  const issues = lines(data.issues);
  const passed = stages.filter(s => s.status === 'passed').length;
  const checks = stages.flatMap(s => array(s.checks));
  const checked = checks.filter(c => c.ok === true).length;
  const title = new Map(stages.map(s => [s.id,asText(s.title)]));
  const command = asText(data.command);
  const digest = createHash('sha256').update(script).digest('base64');
  const current = stages[selected];
  const currentLabel = data.current === 'release' ? '交付' : current ? `G${num(selected)} · ${title.get(current.id)}` : '立项';
  const target = issues.length || current?.status === 'blocked' ? 'blocked' : (data.current === 'release' ? 'passed' : 'active');
  const progress = stages.map(s => `<i class="${state(s.status)}"></i>`).join('');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; script-src 'sha256-${digest}'; base-uri 'none'; object-src 'none'; form-action 'none'">
<title>${escape(project)} · Live2D 工序审片</title>
<style>${styles}</style>
</head>
<body>
<header>
  <div class="page mast">
    <a class="brand" href="#top"><span>L2D</span>工序审片</a>
    <nav aria-label="页面目录"><a href="#workflow">工序</a><a href="#history">记录</a><a href="#links">文件</a></nav>
    <div class="snapshot"><b>离线快照</b><time>${escape(stamp(data.now))}</time><span>本页不自动更新，无法签收</span></div>
  </div>
</header>
<main id="top" class="page">
  <div class="project-row">
    <div class="heading">
      <div class="kicker">Live2D${asText(data.version) ? '　/　'+escape(data.version) : ''}</div>
      <div class="title-row"><h1>${escape(project)}</h1><span class="state ${target}">${escape(phase)}</span></div>
    </div>
    <div class="progress">
      <div><span>工序通过 <b>${passed}</b> / ${stages.length}</span><span>验收项通过 <b>${checked}</b> / ${checks.length}</span></div>
      <div class="meter" aria-hidden="true">${progress}</div>
    </div>
  </div>
  <section class="task ${target}" aria-label="当前任务">
    <div class="step-message"><h2><span>当前任务</span>${escape(currentLabel)}</h2>
    ${asText(data.summary) ? `<p>${escape(data.summary)}</p>` : ''}</div>
    ${command ? `<div class="command"><code id="command">${escape(command)}</code><button id="copy" type="button" aria-live="polite">复制命令</button></div>` : ''}
  </section>
  ${issues.length ? `<div class="issues" role="note"><b>需处理 · ${issues.length}</b><div>
    ${issues.slice(0,3).map(v => `<p>${escape(v)}</p>`).join('')}
    ${issues.length > 3 ? `<details><summary>另有 ${issues.length-3} 项</summary>${issues.slice(3).map(v => `<p>${escape(v)}</p>`).join('')}</details>` : ''}
    </div></div>` : ''}
  <noscript>请在浏览器中启用 JavaScript 后切换工序与画面。此页不提交任何数据。</noscript>
  <div id="workflow">
    ${stages.length ? `<aside>
      <div class="steps-top"><h2>制作顺序</h2><button type="button" id="back" data-current="${selected}">定位当前</button></div>
      <select aria-label="选择工序" id="stage-picker">
      ${stages.map((s,i) => `<option value="${i}" ${i===selected ? 'selected' : ''}>G${num(i)}　${escape(s.title)} · ${states[state(s.status)]}</option>`).join('')}
      </select>
      <ol id="steps">${stages.map((s,i) => `<li><button class="stage-link ${state(s.status)}" data-stage="${i}" type="button"
        ${i===selected ? 'aria-current="step"' : ''} aria-pressed="${i===selected}" aria-controls="detail-${i}">
        <span class="mono">${num(i)}</span><span>${escape(s.title || s.id)}</span>
        <span class="indicator" title="${states[state(s.status)]}">${{passed:'✓',active:'●',review:'◐',blocked:'!',pending:'○'}[state(s.status)]}</span>
        <span class="sr-only">${states[state(s.status)]}</span></button></li>`).join('')}</ol>
    </aside>` : '<aside><p class="empty">尚未载入工序。</p></aside>'}
    ${gallery(data.images)}
    <div id="details">${stages.length ? stages.map((s,i) => stageDetail(s,i,selected===i)).join('') : '<p class="empty">暂无工序要求。</p>'}</div>
  </div>
  ${logBlock(data.history,data.links,title)}
  <footer><span>Live2D　/　${escape(project)}</span><span>仅供检查。工程变更后，请重新导出快照。</span></footer>
</main>
<script>${script}</script>
</body>
</html>`;
}

const script = String.raw`
'use strict';
(() => {
 const el = id => document.getElementById(id);
 const $$ = (query, root = document) => [...root.querySelectorAll(query)];
 const panelButtons = $$('.stage-link');
 const panels = $$('[data-stage-panel]');
 const picker = el('stage-picker');
 function chooseStep(index) {
   if (!panels[index]) return;
   panels.forEach((p,i) => {p.hidden = i !== index;});
   panelButtons.forEach((b,i) => b.setAttribute('aria-pressed',String(i===index)));
   picker.value = String(index);
   if (el('workflow').getBoundingClientRect().top < 40) {
     el('workflow').scrollIntoView({block:'start'});
   }
 }
 panelButtons.forEach((button,index) => {
   button.addEventListener('click',() => chooseStep(index));
   button.addEventListener('keydown',event => {
     const i = { ArrowDown:index+1, ArrowUp:index-1, Home:0, End:panels.length-1 }[event.key];
     if (typeof i !== 'number') return;
     event.preventDefault();
     const next = Math.max(0,Math.min(panelButtons.length-1,i));
     chooseStep(next);
     panelButtons[next].focus();
   });
 });
 picker?.addEventListener('change', () => chooseStep(Number(picker.value)));
 el('back')?.addEventListener('click', e => chooseStep(Number(e.currentTarget.dataset.current)));
 panels.forEach(panel => {
   const tabs = $$('[data-view]',panel);
   tabs.forEach(tab => tab.addEventListener('click',() => {
     tabs.forEach(t => t.setAttribute('aria-pressed', String(t===tab)));
     $$('[data-view-content]',panel).forEach(item => {item.hidden = item.dataset.viewContent !== tab.dataset.view;});
   }));
 });
 const copy = el('copy');
 let timer;
 copy?.addEventListener('click', async () => {
   let ok = false;
   const node = el('command');
   try {await navigator.clipboard.writeText(node.textContent);ok = true;} catch {}
   if (!ok) {
     const range = document.createRange();
     range.selectNodeContents(node);
     const sel = window.getSelection();
     sel.removeAllRanges();sel.addRange(range);
     try {ok = document.execCommand('copy');} catch {}
     if (ok) sel.removeAllRanges();
   }
   copy.textContent = ok ? '已复制' : '已选中，请手动复制';
   clearTimeout(timer);
   timer = setTimeout(() => {copy.textContent = '复制命令';},2600);
 });
 const viewer = el('viewer');
 if (!viewer) return;
 const modes = $$('button[data-mode]');
 const slide = el('wipe');
 const hint = el('view-hint');
 const inputs = ['A','B'].filter(id => el('image-'+id));
 const pictures = inputs.map(id => el('image-view-'+id));
 function show(mode) {
   if (mode==='wipe' && !canWipe()) mode = 'pair';
   viewer.dataset.mode = mode;
   modes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode===mode)));
   updateHint();
 }
 function canWipe() {
   if (pictures.length!==2 || !pictures.every(img=>img.complete && img.naturalWidth>0)) return false;
   const [a,b] = pictures;
   return Math.abs((a.naturalWidth * b.naturalHeight)/(b.naturalWidth * a.naturalHeight) - 1) < .005;
 }
 function updateHint() {
   if (pictures.length<2) return;
   const button = modes.find(b=>b.dataset.mode==='wipe');
   const ok = canWipe();
   button.disabled = !ok;
   if (!ok && viewer.dataset.mode==='wipe') {show('pair');return;}
   hint.textContent = !ok ? '滑动需两张已载入的同画幅图。'
     : viewer.dataset.mode==='wipe' ? '左 A · 右 B，拖动分界。请核对两侧机位。'
     : viewer.dataset.mode==='pair' ? '左 A · 右 B，按各自画幅适配。'
     : '单图显示 A。点击 ↗ 查看原尺寸。';
 }
 modes.forEach(b => b.addEventListener('click',()=>show(b.dataset.mode)));
 slide?.addEventListener('input', () => viewer.style.setProperty('--cut',slide.value+'%'));
 const bg = el('background');
 bg.addEventListener('click',() => {
   const dark = viewer.classList.toggle('dark');
   bg.setAttribute('aria-pressed',String(dark));
   bg.querySelector('span').textContent = dark ? '浅底' : '深底';
 });
 inputs.forEach((id,i) => {
   const input = el('image-'+id);
   const pic = pictures[i];
   const error = pic.parentElement.querySelector('.load-error');
   const loaded = () => {
      const broken = pic.complete && !pic.naturalWidth;
      error.hidden = !broken;
      pic.style.visibility = broken ? 'hidden' : 'visible';
      updateHint();
   };
   input.addEventListener('change',() => {
     const opt = input.selectedOptions[0];
     pic.src = opt.dataset.src;
     pic.alt = opt.textContent;
     el('open-'+id).setAttribute('href',opt.dataset.src);
     if(id==='B'&&viewer.dataset.mode==='single') show('pair');
     loaded();
   });
   pic.addEventListener('error',loaded);
   pic.addEventListener('load',loaded);
   loaded();
 });
})();
`;

const styles = String.raw`
:root {
  --paper:#f4f3ee; --surface:#fffefa; --ink:#202c30; --muted:#5f6a6e; --line:#d9dcd5;
  --soft:#eeefe9; --accent:#a43b24; --ember:#bf4529; --blue:#265a77; --ok:#176454;
  --mono:"Cascadia Mono",Consolas,"Liberation Mono",monospace;
  --sans:"Segoe UI","Microsoft YaHei UI","Microsoft YaHei","PingFang SC",system-ui,sans-serif;
  --gutter:clamp(18px,3.4vw,64px);
  font-family:var(--sans);color:var(--ink);background:var(--paper);font-size:14px;
  font-synthesis:none;line-height:1.65;-webkit-font-smoothing:antialiased;
}
* {box-sizing:border-box}
[hidden]{display:none!important}
body,ul,ol,h1,h2,p {margin:0}
body {overflow-wrap:anywhere}
li {list-style:none}
ul,ol {padding:0}
section,article,div,button,aside,li {min-width:0}
button,select,input {font:inherit;color:inherit;letter-spacing:inherit}
button,select,summary,a {cursor:pointer}
button {border:0;background:none;line-height:1.45;padding:0}
button:disabled {cursor:default;color:#8a9192}
button:hover:not(:disabled),a:hover {color:var(--accent)}
a {color:inherit;text-decoration:none}
a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible,select:focus-visible{outline:2px solid #078479;outline-offset:3px}
code,.mono,time,.count {font-family:var(--mono);font-variant-numeric:tabular-nums}
.sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.page {max-width:1632px;margin:auto;padding-inline:var(--gutter)}
header {color:#fff;background:#202b2e}
.mast,.snapshot,.brand,nav,.title-row,.stage-meta,.step-message h2,.progress>div,.picks,.pick,.modes,.section-tabs,.gallery-foot,.steps-top,.gallery-top,footer,.evidence-meta,.command {display:flex;align-items:center}
.mast {min-height:60px;gap:clamp(20px,4vw,80px);flex-wrap:wrap}
.brand {gap:13px;font-size:17px;font-weight:600;letter-spacing:.06em;white-space:nowrap}
.brand span {font:700 16px/30px var(--mono);letter-spacing:.04em;padding:0 8px;background:#c7492c;color:#fff;border-radius:3px}
nav {gap:26px;color:#dfe5e5;font-size:13px}
.mast a:hover {color:#ffb69b}
.snapshot {margin-left:auto;gap:15px;color:#c6d0d0;font-size:12px}
.snapshot b {color:#f2d5bd;font-weight:500}
.snapshot span {border-left:1px solid #485357;padding-left:15px}
.project-row {display:flex;justify-content:space-between;gap:36px;padding:25px 0 22px;align-items:center}
.kicker {font:600 12px/1.4 var(--mono);color:var(--muted);letter-spacing:.07em;margin-bottom:6px}
.title-row {gap:8px 16px;flex-wrap:wrap}
h1 {font-size:clamp(23px,2.25vw,36px);font-weight:650;line-height:1.25;letter-spacing:.02em}
h2 {font-size:16px;line-height:1.45;letter-spacing:.015em;font-weight:650}
.state {font-size:12px;display:inline-flex;align-items:center;gap:7px;border-radius:4px;padding:4px 9px;line-height:1.35;color:var(--muted);background:#e9ece7;flex:none;max-width:100%}
.state::before {content:"";width:6px;height:6px;flex:0 0 6px;border-radius:50%;background:currentColor}
.state.passed {color:var(--ok);background:#e0f0e8}
.state.active {background:#f6e4d7;color:#973a1e}
.state.review {background:#e2edf2;color:var(--blue)}
.state.blocked {color:#a3271f;background:#fae3df}
.progress {width:300px;max-width:100%;flex:none}
.progress>div {justify-content:space-between;gap:10px;font-size:13px;color:var(--muted)}
.progress b {font:600 21px/1.3 var(--mono);margin-left:6px;color:var(--ink)}
.progress .meter {margin-top:9px;gap:4px}
.meter i {flex:1;height:5px;background:#d4d9d5;border-radius:1px}
.meter .active,.meter .blocked {background:var(--ember)}
.meter .passed {background:var(--ok)}
.meter .review {background:var(--blue)}
.task {display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto);background:#e5e8e2;border-inline-start:3px solid var(--accent);gap:14px 22px;align-items:center;padding:14px 18px}
.task.passed{border-color:var(--ok)}
.step-message h2 {font-size:14px;gap:5px 14px;flex-wrap:wrap}
.step-message h2 span {letter-spacing:.03em;color:var(--muted);font-size:12px;font-weight:500}
.step-message p {font-size:13px;color:#435154;margin-top:4px;white-space:pre-line}
.command {gap:12px;max-width:min(47vw,725px);background:var(--surface);border:1px solid #cdd2cb;padding:7px 8px 7px 13px;border-radius:5px}
.command code {font-size:12px;line-height:1.6;white-space:pre-wrap;user-select:all;flex:1}
#copy {background:var(--ink);color:#fff;padding:7px 12px;border-radius:3px;font-size:12px;flex:none}
#copy:hover {background:var(--accent);color:white}
.issues {background:#fff0e8;border-left:3px solid var(--ember);padding:12px 18px;display:flex;align-items:baseline;gap:8px 16px;line-height:1.65;font-size:13px;color:#7a2a1b}
.issues b {flex:none}
.issues p+p,.remarks p+p{margin-top:6px}
summary {font-size:13px;color:var(--accent);margin-top:8px}
#workflow,.below {display:grid;border:1px solid var(--line);background:var(--surface);scroll-margin-top:12px}
#workflow {margin-top:18px;grid-template-columns:clamp(220px,18vw,278px) minmax(0,1.12fr) minmax(360px,1fr);align-items:stretch}
aside {border-right:1px solid var(--line);padding-bottom:12px}
.steps-top,.gallery-top,.column-title {min-height:63px;justify-content:space-between;gap:8px;padding:12px 19px}
.steps-top h2,.gallery-top h2,.column-title {font-size:15px}
#back {color:var(--accent);font-size:12px;padding:5px 0}
#back:hover {text-decoration:underline}
#stage-picker {display:none}
.stage-link {text-align:left;display:grid;align-items:center;grid-template-columns:19px minmax(0,1fr) 15px;gap:6px;width:100%;padding:10px 14px 10px 15px;border-left:3px solid transparent;color:#4e5a5c;font-size:13px;min-height:40px}
.stage-link .mono,.indicator {font-size:12px;color:#788486}
.stage-link:hover {background:#f6f6f2}
.stage-link[aria-pressed="true"] {border-color:var(--ember);background:#faede4;color:var(--accent);font-weight:600}
.stage-link[aria-pressed="true"] .mono {color:var(--accent)}
.indicator {display:block;text-align:center;font-size:14px;line-height:1}
.passed .indicator {color:var(--ok);font-weight:700}
.active .indicator,.blocked .indicator {color:var(--ember);font-weight:700}
.review .indicator {color:var(--blue)}
.gallery {padding:0 19px}
.gallery-top {padding-inline:0}
.modes {border:1px solid var(--line);padding:2px;border-radius:4px;gap:2px}
.modes button {font-size:12px;padding:4px 10px;border-radius:3px}
.modes button[aria-pressed="true"] {color:#fff;background:#344245}
.picks {gap:10px;margin-bottom:12px}
.pick {flex:1;border-bottom:1px solid var(--line);padding:0 0 5px;gap:5px}
.pick label,.pane-id {font:600 12px var(--mono);background:#304245;color:white;padding:3px 5px;border-radius:3px}
.pick label[for=image-B],.pane[data-side=B] .pane-id {background:var(--accent)}
.pick select {min-width:0;flex:1;height:27px;font-size:12px;background:var(--surface);border:none;text-overflow:ellipsis}
.open-image {font-size:17px;line-height:1.3;color:#526265;padding:0 4px}
.no-image,#viewer {background:#f0f0ec;color:#566365;position:relative;display:flex;align-items:stretch;min-height:350px;height:clamp(480px,54vh,740px);border:1px solid #dde0da}
.no-image {display:grid;place-items:center;padding:22px;text-align:center;margin-bottom:20px}
#viewer {--cut:50%;--tile:#00000006;background-image:conic-gradient(var(--tile) 0 25%,transparent 0 50%,var(--tile) 0 75%,transparent 0);background-size:24px 24px}
#viewer.dark {background-color:#303b3d;--tile:#ffffff05;border-color:#394649;color:white}
.pane {flex:1;position:relative;overflow:hidden}
.art {width:100%;height:100%;object-fit:contain;display:block;user-select:none}
.pane-id {position:absolute;z-index:1;top:10px;left:10px;opacity:.85}
.pane[data-side=B] .pane-id {left:auto;right:10px}
.load-error {position:absolute;left:0;top:50%;text-align:center;width:100%;padding:10px;font-size:13px}
#viewer[data-mode=single] .pane[data-side=B],#viewer[data-mode=single] .pane-id {display:none}
#viewer[data-mode=pair] .pane[data-side=B] {border-left:1px solid #8d9494}
#viewer[data-mode=wipe] .pane {position:absolute;inset:0}
#viewer[data-mode=wipe] .pane[data-side=A] {clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
#viewer[data-mode=wipe] .pane[data-side=B] {clip-path:inset(0 0 0 var(--cut))}
.wipe-line,#wipe {display:none}
#viewer[data-mode=wipe] .wipe-line {position:absolute;top:0;bottom:0;width:2px;left:var(--cut);transform:translateX(-50%);background:var(--accent);box-shadow:0 0 0 1px #ffffff95;z-index:2;display:block;pointer-events:none}
.wipe-line b {position:absolute;left:1px;top:50%;transform:translate(-50%,-50%);width:30px;height:30px;display:grid;place-items:center;background:var(--accent);color:#fff;border-radius:100%;font-size:17px}
#viewer[data-mode=wipe] #wipe {position:absolute;inset:0;z-index:3;width:100%;height:100%;cursor:ew-resize;opacity:0;display:block;margin:0;touch-action:pan-y}
#viewer:focus-within {outline:2px solid #078479;outline-offset:2px}
.gallery-foot {min-height:48px;justify-content:space-between;color:var(--muted);font-size:12px;gap:12px;padding-block:10px}
#background {display:flex;align-items:center;flex:none;gap:7px;font-size:12px}
#background i {width:13px;height:13px;border:1px solid var(--ink);background:#344245;border-radius:2px}
#background[aria-pressed=true] i {background:var(--surface)}
#details {border-left:1px solid var(--line)}
.stage-head {padding:21px 24px 16px}
.stage-meta {justify-content:space-between;gap:8px;color:var(--muted);font-size:12px}
.stage-meta b {color:var(--accent);margin-right:10px}
.stage-head h2 {font-size:21px;margin:12px 0 5px;line-height:1.45}
.stage-head p,.remarks p,.event p,.verification p,.evidence p {font-size:13px;white-space:pre-line;color:var(--muted)}
.remarks {border-left:2px solid #bcbcae;padding:0 0 0 12px;margin-top:14px;font-size:13px}
.remarks p {margin-top:5px}
.section-tabs {gap:24px;border-bottom:1px solid var(--line);padding:0 24px}
.section-tabs button {padding:11px 0;color:#5c6869;font-weight:600;border-bottom:2px solid transparent;margin-bottom:-1px;font-size:13px}
.section-tabs span {font:12px var(--mono);margin-left:4px}
.section-tabs button[aria-pressed=true] {color:var(--accent);border-color:var(--accent)}
.detail-body {padding:0 24px 12px}
.detail-body li,.event,#links li {padding:14px 0;border-bottom:1px solid #e3e5df}
.detail-body li:last-child,.event:last-child,#links li:last-child {border-bottom:0}
.verification {display:grid;grid-template-columns:21px 1fr;align-items:start;gap:9px}
.check-code {display:inline-block;margin-right:8px;color:var(--muted);font:12px var(--mono)}
.tick {line-height:16px;border:1px solid #acb5b4;border-radius:50%;color:#6d7777;text-align:center;font-size:15px;width:18px;height:18px;margin-top:3px}
.verified .tick {background:#e0f0e8;color:var(--ok);border-color:#8abcac;font-size:12px}
.check-text {line-height:1.7;font-size:14px}
.verification p,.evidence p,.event p {margin-top:5px}
.evidence-meta {justify-content:space-between;align-items:baseline;gap:6px}
.evidence-meta code {color:#33494a;font-weight:600;font-size:13px}
.evidence-meta span {font:12px var(--mono);color:var(--muted)}
.evidence small,.muted {display:block;color:var(--muted);font-size:12px;margin-top:5px}
.file-link {color:var(--blue);display:flex;align-items:baseline;gap:7px;justify-content:space-between;line-height:1.65}
.file-link span {font-size:15px;flex:none}
.evidence .file-link {margin-top:6px;font-size:13px}
.below {margin:18px 0 0;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr)}
.below section {padding:20px 24px;scroll-margin-block-start:16px}
#links {border-left:1px solid var(--line)}
.count {font-size:13px;font-weight:500;color:var(--muted);margin-left:5px}
.event {display:grid;grid-template-columns:145px minmax(0,1fr);gap:10px;font-size:13px}
.event time {font-size:12px;color:#536767;margin-top:2px}
.event span {color:#627173;margin-left:5px}
.empty {padding:22px 18px;color:var(--muted);font-size:13px}
footer {padding:20px 0 28px;justify-content:space-between;gap:10px;color:var(--muted);font-size:12px}
@media (max-width:1150px){
 :root{--gutter:20px}
 .mast {gap:24px}
 #workflow {grid-template-columns:211px minmax(0,1fr) minmax(314px,.94fr)}
 .stage-head,.section-tabs,.detail-body,.steps-top,.gallery {padding-inline:15px}
 .stage-link {padding-inline:11px;gap:4px;font-size:12px}
 .stage-head h2 {font-size:19px}
 .modes button {padding:4px 7px}
 .snapshot {gap:10px}
 .snapshot span {padding-left:10px}
 .command {max-width:40vw}
}
@media (max-width:980px){
 .mast {min-height:56px;gap:12px 22px}
 .snapshot {justify-content:end;gap:2px 12px;flex-wrap:wrap;flex:1}
 .snapshot span {border:0;padding:0}
 #workflow {grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 aside {display:flex;gap:16px;align-items:center;border:none;border-bottom:1px solid var(--line);grid-column:1/-1;padding:12px 16px}
 #steps {display:none}
 .steps-top {gap:20px;min-height:0;padding:0}
 #stage-picker {display:block;flex:1;min-width:0;border:1px solid #ccd3cd;font-size:14px;border-radius:3px;padding:7px 8px;background:var(--surface)}
 .project-row {gap:16px}
 .progress {width:260px}
 .task {display:flex;align-items:stretch;flex-direction:column;gap:10px}
 .command {max-width:100%}
 .event {gap:3px;grid-template-columns:minmax(0,1fr)}
 .gallery {padding-inline:13px}
}
@media (max-width:730px){
 :root{--gutter:14px}
 .mast {gap:8px 16px;padding-block:11px}
 .brand {font-size:15px;gap:10px}
 .brand span{font-size:14px;line-height:26px}
 nav {margin-left:auto;gap:15px}
 .snapshot {min-width:100%;justify-content:start;font-size:11px;gap:0 10px}
 .project-row {align-items:stretch;flex-direction:column;gap:12px;padding:18px 0 14px}
 .progress {width:100%}
 .progress b {font-size:17px}
 .progress .meter {margin-top:6px}
 .title-row {gap:9px}
 .task,.issues {padding:12px}
 .issues {display:block}
 .command {gap:6px;flex-wrap:wrap}
 #copy {padding:6px 10px}
 #workflow,.below {display:block;margin-top:14px}
 aside {flex-wrap:wrap;gap:6px;padding:10px 14px}
 .steps-top {width:100%}
 #viewer,.no-image {height:clamp(290px,55vh,480px);min-height:0}
 #viewer[data-mode=pair] {height:clamp(235px,76vw,410px)}
 .picks {flex-wrap:wrap;gap:6px}
 .pick {flex-basis:128px}
 .gallery-top {min-height:54px}
 #details,#links {border-left:none;border-top:1px solid var(--line)}
 .stage-head,.below section {padding:15px}
 footer {align-items:start;flex-direction:column;gap:4px}
}
@media (max-width:390px) {
 .snapshot {font-size:10px}
 .modes button {font-size:11px;padding:4px 6px}
 .gallery-top h2 {font-size:14px}
 .progress>div {font-size:12px}
 .gallery {padding-inline:10px}
 .section-tabs{gap:14px}
}
@media print {
 :root{--gutter:0;font-size:11px;background:white}
 header,.task,.issues,.gallery,.stage,.below {color:black;background:white}
 .mast nav,.command,#back,.section-tabs,.gallery-top .modes,.gallery-foot,#stage-picker,#steps,aside {display:none!important}
 #workflow,.below {display:block}
 #details,#links {border:0}
 article[hidden],.detail-body[hidden] {display:block!important}
 .stage {break-before:page}
 .step-message,.verification,.event {break-inside:avoid}
 .brand span,.snapshot,.snapshot b {color:black}
}
`;

