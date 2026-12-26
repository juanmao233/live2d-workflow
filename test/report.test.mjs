import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { renderReport } from '../ui/report.mjs';
import { stages } from '../lib/contract.mjs';

const sample = {
  project: '演示工程',version: 'V57',now:'2025-08-07T10:35:10.000Z',phase:'首件核对',current:'pilotLight',
  command:'node flow.mjs next --project demo',summary:'先看三件的明暗。',issues:['袖口内衬缺少投影'],
  stages:stages.map((s,i)=>({...s,status:i<2?'passed':i===2?'blocked':'pending',checks:s.checks.map(c=>({...c,ok:i<2})),
    evidence:i===2?[{key:'shadows',href:'work/二分.json',label:'二分依据'}]:[],
    notes:i===2?['请核对袖口。']:[]})),
  history:[{time:'2025-08-07T10:34:00Z',stage:'scope',event:'创建工程',detail:'已登记原画'}],
  images:[{src:'refs/原画.png',role:'standing',label:'立绘 A'},{src:'preview/pose.jpg',role:'neutral',label:'模型 B'}],
  links:[{label:'操作手册',href:'../../manual/操作手册.md'}]
};

test('offline report includes the complete contract, current step, proof, art and log', () => {
  const html=renderReport(sample);
  assert.equal((html.match(/data-stage-panel=/g)??[]).length,14);
  assert.equal((html.match(/class="check-code"/g)??[]).length,45);
  assert.match(html,/id="detail-2" data-stage-panel="2"\s+aria-labelledby="title-2"/);
  assert.match(html,/data-stage-panel="1" hidden/);
  assert.match(html,/二分依据/);assert.match(html,/请核对袖口/);
  assert.match(html,/创建工程/);assert.match(html,/袖口内衬缺少投影/);
  assert.match(html,/src="refs\/%E5%8E%9F%E7%94%BB\.png"/);
  assert.match(html,/href="\.\.\/\.\.\/manual\/%E6%93%8D/);
  assert.match(html,/data-mode="wipe"/);assert.match(html,/id="copy"/);
  assert.match(html,/无法签收/);assert.match(html,/本页不自动更新/);
  const js=html.split('<script>')[1].split('</script>')[0];
  const hash=createHash('sha256').update(js).digest('base64');
  assert.ok(html.includes("script-src 'sha256-"+hash+"'"));
  assert.doesNotThrow(()=>new Function(js));
});

test('empty report and incomplete project metadata do not invent approvals',()=>{
  for(const data of [null,{}, {stages:[null,''],images:[{}],history:[null]}]) {
    const html=renderReport(data);
    assert.match(html,/尚未载入工序/);assert.match(html,/尚无可显示的原画/);
    assert.doesNotMatch(html,/id="copy"|<img |undefined|null项目/);
  }
});

test('rejects nonlocal and ambiguous paths; escapes all report fields',()=>{
  const bad=['javascript:alert(1)','https://invalid.example/a.png','//share/a.png','../outside.png',
    'Z:\\tmp\\img.png','file:///Z:/img.png','a/../../img.png','%2e%2e/a.png','x%2Fy.png','%252e%252e/a.png',
    './..\\a.png','data:image/png;base64,foo','../../manual/../bad.md','a.cmd','x.html',
    '../..//manual/test.html','/tmp/bad.jpg','a\u0000.png','x?b.png','no#img.png','../../manualX/bad.md'];
  const payload = '</script><script>alert(1)</script><img src=x onerror="boom">';
  const html=renderReport({project:payload,version:payload,command:payload,summary:payload,issues:[payload],
    history:[{stage:payload,event:payload,detail:payload}],stages:[{title:payload,section:payload,description:payload,status:payload,
    notes:[payload],checks:[{label:payload,finding:payload,id:payload}],evidence:bad.map(href=>({href,label:payload}))}],
    links:bad.map(href=>({href,label:payload})),images:bad.map(src=>({src,label:payload}))});
  assert.equal((html.match(/<script>/g)??[]).length,1);
  assert.equal((html.match(/<\/script>/g)??[]).length,1);
  assert.ok(!html.includes(payload));assert.ok(html.includes('&lt;/script&gt;'));
  assert.doesNotMatch(html,/<img |target="_blank"/);
});

