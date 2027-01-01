import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {PNG} from 'pngjs';
import {scanInk} from '../lib/pen-scan.mjs';
import {compilePen,resolvePen,penFile,penScript} from '../lib/pen.mjs';

const plan={name:'A',size:[100,200],color:'F2E7E7',outline:[[25,20,1],[70,50],[60,125],[31,80]],strokes:[[[40,42],[48,64],[43,70]]]};
test('pen creates independent paths with handles and a clipped detail',()=>{
 const a=compilePen(plan);
 assert.deepEqual(a.layers.map(x=>x.label),['底色','内纹','连续外轮廓']);
 assert.equal(a.layers[1].clip,true);
 assert.deepEqual(a.layers[0].paths[0].p[0],[[25,20],[25,20],[25,20]]);
 assert.notDeepEqual(a.layers[0].paths[0].p[1][1],[70,50]);
 assert(a.layers.every(l=>l.paths.every(p=>p.closed)));
 assert.equal(compilePen({...plan,strokes:[]}).layers.length,2);
});
test('pen rejects invalid, folded and unbounded paths',()=>{
 for(const overrides of [{name:'";alert(1)'},{width:Infinity},{size:[0,1]},{color:'00000Z'},{outline:[[2,2],[4,4],[6,6]]},
 {outline:[[2,3],[20,20],[20,4],[5,23]]},{outline:[[3,3],[20,5],[0,7],[3,3]]},{strokes:[[[1,1]]]}, {strokes:[[[1,2],[100,4]]]}, {place:{canvas:[100,200],scale:2,offset:[8,18]}}])
 assert.throws(()=>compilePen({...plan,...overrides}));
});
test('pen point table is numeric, exact-length, ordered and non-mutating',()=>{
 const t=structuredClone(plan);t.outline[1][0]=null;t.strokes[0][2][1]=null;
 assert.deepEqual(resolvePen(t,[70,70]),plan);assert.equal(t.outline[1][0],null);
 for(const a of [[70],[70,70,1],['70',70],[70,Infinity],null])assert.throws(()=>resolvePen(t,a));
});
test('pen scan returns source x centres and ignores transparent black',t=>{
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'ink-'));t.after(()=>fs.rmSync(work,{force:true,recursive:true}));
 const file=path.join(work,'codec.png');
 const png=new PNG({width:8,height:2,fill:true});png.data.fill(0);
 for(const x of [1,3,4,6])png.data[(x+8)*4+3]=255;
 fs.writeFileSync(file,PNG.sync.write(png));
 assert.deepEqual(scanInk(file,[2,0,7,2],1).rows,[[0],[1,3.5,6]]);
 assert.throws(()=>scanInk(file,[2,1,10,2],1));assert.throws(()=>scanInk(file,null,0));
});
test('published exercise produces a nonexecuted JSX in a new file and preserves original',t=>{
 const md=fs.readFileSync(new URL('../manual/04_钢笔勾线与分层平涂.md',import.meta.url),'utf8');
 const piece=JSON.parse(md.split('\n').find(x=>x.startsWith('{"name":"D2"')));
 const data=compilePen({...piece,place:{canvas:[3548,7096],scale:.79033,offset:[1585.70576,905.4835]}});
 const [x,y]=data.layers[0].paths[0].p[0][0];
 assert(Math.abs(x-(2003+16*.79033))<.00001&&Math.abs(y-(945+90*.79033))<.00001);
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'ink-'));t.after(()=>fs.rmSync(work,{force:true,recursive:true}));
 const f=path.join(work,'pen.json'),v=path.join(work,'pts.json');
 piece.strokes[0][1][0]=null;
 fs.writeFileSync(f,JSON.stringify(piece));fs.writeFileSync(v,'[668.5]');
 const out=penFile(f,v);assert.equal(out.executed,false);
 const jsx=fs.readFileSync(out.file,'utf8');
 assert.equal(jsx,'#target photoshop\n'+penScript(f,v).script+'\n');
 assert.match(jsx,/^#target photoshop/);assert.doesNotMatch(jsx,/saveAs|app\.open|eval\(|new File/);
 assert.throws(()=>penFile(f,v),/EEXIST/);
});
