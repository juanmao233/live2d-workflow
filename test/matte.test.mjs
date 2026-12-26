import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
import {recoverNeutral} from '../lib/matte.mjs';

// Tiny RGBA sample vectors, no model or platform dependency.
const clear=[[0,0,0],[255,255,255],[247,243,239]];
const opaque=[[255,246,239],[255,246,239],[255,246,239]];
const soft=[[5,3,41],[158,156,194],[153,149,184]]; // 40% coverage, all three channels at half ties
const pack=(channels,width=channels.length)=>PNG.sync.write({
 width,height:channels.length/width,data:Buffer.from(channels.flatMap(rgb=>[...rgb,255]))
});
const encode=(samples,width)=>Object.fromEntries(['black','white','matte'].map((name,i)=>[
 name,pack(samples.map(p=>p[i]),width)
]));
const decode=samples=>PNG.sync.read(recoverNeutral(encode(samples),samples.length,1)).data;

test('三底复核保留近浅底色的实心像素，同时按偶数舍入半覆盖通道',()=>{
 const samples=[clear,opaque,soft];
 const input=encode(samples),before=structuredClone(input);
 assert.deepEqual([...decode(samples)],[0,0,0,0,255,246,239,255,12,8,102,102]);
 const out=recoverNeutral(input,3,1);
 assert.deepEqual(out,recoverNeutral(input,3,1));
 for(const k of Object.keys(input))assert.deepEqual([...input[k]],[...before[k]]);
});
test('缩放产生的饱和亮边与暗边可共同解释，仍限制覆盖率和低覆盖颜色',()=>{
 const over=[[0,0,0],[255,255,255],[255,253,249]];
 const edge=[[255,255,253],[255,251,244],[255,252,244]];
 const low=[[1,2,0],[254,255,253],[246,243,237]];
 assert.deepEqual([...decode([over,edge,low])],[0,0,0,0,255,255,253,255,100,200,0,2]);
});
test('拒绝错位画幅、非不透明的任一底图和坏 PNG',()=>{
 const samples=[clear,opaque,soft,opaque],input=encode(samples);
 for(const k of Object.keys(input)){
  const wrong=encode(samples,2);
  assert.throws(()=>recoverNeutral({...input,[k]:wrong[k]},4,1),/尺寸/);
  const transparent=PNG.sync.read(input[k]);
  transparent.data[transparent.data.length-1]=254;
  assert.throws(()=>recoverNeutral({...input,[k]:PNG.sync.write(transparent)},4,1),/不透明/);
  assert.throws(()=>recoverNeutral({...input,[k]:input[k].subarray(0,12)},4,1));
 }
 assert.throws(()=>recoverNeutral(input,0,1),/尺寸/);
});
test('拒绝黑白倒置、通道分歧、浅底错帧和整幅无信号',()=>{
 const mixed=[clear,opaque,soft],input=encode(mixed);
 assert.throws(()=>recoverNeutral({...input,white:input.black,black:input.white},3,1),/通道/);
 assert.throws(()=>decode([clear,opaque,[soft[0],[158,132,194],soft[2]]]),/通道/);
 assert.throws(()=>decode([clear,opaque,[soft[0],soft[1],[153,165,184]]]),/通道/);
 assert.throws(()=>decode([clear,opaque,[[0,0,0],[255,255,255],[40,30,20]]]),/通道/);
 assert.throws(()=>decode([opaque,opaque]),/前景或背景/);
 assert.throws(()=>decode([clear,clear]),/前景或背景/);
});
