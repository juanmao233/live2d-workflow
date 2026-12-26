import {test,after} from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {samples,pixels} from './fixtures.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {compareImages,imageInfo} from '../lib/vision.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'l2d-vision-'));
after(()=>{if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^l2d-vision-[A-Za-z0-9]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true})});
const {ref,hidden,solid,narrow,jpeg,other,changed}=samples(tmp);

test('PNG 透明通道、纯色底和 JPEG 编码分别识别',()=>{
  assert.equal(imageInfo(ref).background,'alpha');
  assert.equal(imageInfo(solid).background,'solid');
  assert.equal(imageInfo(jpeg).format,'jpeg');
  assert.throws(()=>imageInfo(fileURLToPath(import.meta.url)),/PNG/);
});
test('同位重读不漂移，前景之外的透明像素不参与 RGB',()=>{
  const v=compareImages(ref,hidden,{mode:'portrait',regions:[{name:'头部',box:[.31,.33,.38,.28]}]});
  assert.equal(v.ok,true,JSON.stringify(v.issues));
  assert.equal(v.metrics.regions.length,2);
  for(const roi of v.metrics.regions){assert.equal(roi.rgbMAE,0);assert.equal(roi.iou,1)}
});
test('透明稀疏样本不因全图面积过小被拒绝',()=>{
  const row=Array(256).fill([0,0,0,0]);row[100]=[5,3,41,102];
  const a=pixels(tmp,'sparse.png',[row]);
  assert.equal(compareImages(a,a,{mode:'alpha'}).ok,true);
});
test('同尺寸 JPEG 色阶反转在局部视觉检查被拒绝',()=>{
  assert.equal(compareImages(jpeg,jpeg,{mode:'portrait'}).ok,true);
  const q=compareImages(jpeg,other,{mode:'portrait'});
  assert.equal(q.ok,false);
  assert(q.issues.some(x=>x.includes('色差')));
});
test('没有可靠 Alpha 的底色图禁止拿来审核材质透明度',()=>{
  const filled=solid;
  assert.equal(compareImages(filled,filled,{mode:'alpha'}).ok,false);
});
test('宽高比不符禁止自动拉伸',()=>{
  assert(compareImages(narrow,ref,{mode:'structure'}).issues.some(x=>x.includes('宽高比')));
});
test('显式负形扫描与空白区域',()=>{
  const scans=[{name:'行内空隙',x:.5,y:.5}];
  const original=compareImages(ref,ref,{scans});
  assert(original.ok,JSON.stringify(original.issues));
  assert.equal(original.metrics.scans[0].ref.width,3);
  const missing=compareImages(ref,changed,{scans});
  assert.equal(missing.ok,false);
  assert.equal(missing.metrics.scans[0].candidate,null);
  assert(missing.issues.some(x=>x.includes('行内空隙')));
  const bad=compareImages(ref,ref,{regions:[{name:'空白',box:[0,0,.03,.03]}],scans:[{name:'背景',x:0,y:0}]});
  assert(!bad.ok);
  assert(bad.issues.some(x=>x.includes('缺少有效前景')));
  assert(bad.issues.some(x=>x.includes('未落在')));
});
test('无效模式和越界 ROI 不会被静默忽略',()=>{
  assert.throws(()=>compareImages(ref,ref,{mode:'bogus'}),/未知/);
  assert.throws(()=>compareImages(ref,ref,{regions:[{name:'越界',box:[.2,.2,1,.5]}]}),/归一化/);
  assert.throws(()=>compareImages(ref,ref,{regions:[{name:'负宽',box:[0,0,-.01,.1]}]}),/归一化/);
});

