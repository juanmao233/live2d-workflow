// Numeric codec vectors only. Real drawing acceptance remains with the creator.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {samples,pixels,prepFiles,drawingRecord} from './fixtures.mjs';
import {checkArt,checkTrial,place,inspectDrawing,trialTemplate,penMap} from '../lib/drawing.mjs';

function setup(t){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'l2d-study-'));
 t.after(()=>{if(path.dirname(d)===path.resolve(os.tmpdir())&&/^l2d-study-[A-Za-z0-9]{6}$/.test(path.basename(d)))fs.rmSync(d,{recursive:true,force:true})});
 const p=samples(d),get=(_,f)=>path.join(d,f);
 prepFiles(d,p);
 return {d,p,get};
}
test('局部试绘按源框和目标框做同一倍率的等比平移，拦截拉伸、裁丢、点位错和重复',()=>{
 const i=drawingRecord().items[0],src={width:3,height:2},dst={width:12,height:12};
 const run=v=>place({...i,...v},src,dst);
 assert.deepEqual(run({}).readings[0].offset,[0,0]);
 assert.throws(()=>run({target:[1,1,9,3]}),/非等比/);
 assert.throws(()=>run({crop:[0,0,4,2]}),/越界/);
 assert.throws(()=>run({anchors:[]}),/至少/);
 assert.throws(()=>run({anchors:[i.anchors[0],i.anchors[0]]}),/重复/);
 assert.throws(()=>run({anchors:[i.anchors[0],{name:'B',src:[2,1],dst:[1,2]}]}),/无法/);
});
test('绘制依据可共用大图，不可缺少备注、复用裁框或拿别处的图代替',t=>{
 const {d,get}=setup(t),file=path.join(d,'art.json'),a=drawingRecord();
 fs.writeFileSync(file,JSON.stringify(a));
 assert.equal(inspectDrawing(file).result.placements.length,1);
 const p=penMap(file,a.items[0].id),it=a.items[0];
 assert.deepEqual(p.place.offset,[it.target[0]-it.crop[0]*it.scale,it.target[1]-it.crop[1]*it.scale]);
 assert(p.size.every(Number.isFinite));assert.equal(p.overlay,a.overlay);
 assert.throws(()=>penMap(file,'NotAValidSample'),/没有这件/);
 assert.deepEqual(fs.readdirSync(d).filter(x=>x.endsWith('.json')),['art.json']);
 assert.throws(()=>checkArt({...a,bodyNotes:''},get),/bodyNotes/);
 assert.throws(()=>checkArt({...a,overlay:a.board},get),/复用/);
 assert.throws(()=>checkArt({...a,items:[]},get),/至少/);
 assert.throws(()=>checkArt({...a,items:[a.items[0],{...a.items[0],id:'Other'}]},get),/重复/);
 a.items[0].file='../x.png';fs.writeFileSync(file,JSON.stringify(a));
 assert.throws(()=>inspectDrawing(file),/路径/);
});
test('公式正确但回装点在全透明区时，不能用空处交差',t=>{
 const {d,get}=setup(t),a=drawingRecord();
 const rows=Array.from({length:12},(_,y)=>Array.from({length:12},(_,x)=>[x,y,0,(x===11&&y===11)?255:0]));
 pixels(d,'sparse.png',rows);pixels(d,'basis.png',rows.map(r=>r.slice().reverse()));
 a.overlay='sparse.png';a.board='basis.png';
 assert.throws(()=>checkArt(a,get),/未见可辨线缘/);
 pixels(d,'noisy.png',rows.map(r=>r.map(([x,y])=>[253+x%2,253+y%2,253,255])));
 a.overlay='noisy.png';
 assert.throws(()=>checkArt(a,get),/未见可辨线缘/);
});
test('原位、双向、重开必须同机位且能复位，忽略全透明区 RGB',t=>{
 const {d,get}=setup(t),a={...trialTemplate(),id:'Eye',home:'reference.png',solo:'opaque.png',positive:'changed.png',negative:'opposite.png',restored:'hidden-rgb.png',move:'TEST',observation:'TEST',correction:'TEST'};
 const rows=Array.from({length:5},(_,j)=>Array.from({length:8},(_,k)=>[j,k,30,255]));
 pixels(d,a.negative,rows);
 const run=v=>checkTrial({...a,...v},get,['Eye']);
 assert.equal(run({}).resetSame,true);
 assert.throws(()=>run({id:'Arm'}),/登记/);
 assert.throws(()=>run({negative:a.positive}),/复用/);
 assert.throws(()=>run({negative:'narrow.png'}),/机位/);
 fs.copyFileSync(get('',a.negative),get('','moved.png'));
 assert.throws(()=>run({restored:'moved.png'}),/复位/);
 fs.copyFileSync(get('',a.home),get('','reopened.png'));
 assert.throws(()=>run({positive:'hidden-rgb.png',restored:'reopened.png'}),/像素差异/);
});
