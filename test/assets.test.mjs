import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {zipSync,unzipSync} from 'fflate';
import {inspectAsset,verifyRuntimeMatch,verifyPsdPreview,checkScreenButtons} from '../lib/assets.mjs';

// Optional local regression for the C008 V10 archive. Never scan neighbouring folders.
const dir=process.env.L2D_C008_TEST;
const sampleZip=dir&&path.join(dir,'05_Delivery/LiuYan_V10_VTS.zip');
const local={skip:!dir&&'需要私有的 C008 V10 工程，设置 L2D_C008_TEST 以运行'};
function fixture(t){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'L2D-evidence-')),created=[];
  t.after(()=>{for(const name of created)fs.unlinkSync(name);fs.rmdirSync(tmp)});
  return b=>{
    const f=path.join(tmp,'evidence-'+created.length);
    fs.writeFileSync(f,b,{flag:'wx'});created.push(f);return f;
  };
}
const asJson=v=>Buffer.from(JSON.stringify(v));
const data={
  'build/编译.mjs':Buffer.from('export const unit=1;'),
  'data/rig.json':asJson({params:[{id:'angle'}],meshes:[{id:'m',verts:[[0,0],[0,1],[1,1]],uv:[[0,0],[0,1],[1,1]],tri:[[0,1,2]]}]})
};
const pack=a=>zipSync(a,{level:0});

test('VTS 屏幕位只允许 -1 或 1 至 8，未分配的键可重复，键盘绑定不变',()=>{
  const row=ScreenButton=>({Triggers:{Trigger1:'N5',ScreenButton}});
  const keys=[-1,1,2,3,4,5,6,7,8,-1].map(row);
  const original=structuredClone(keys);
  assert.deepEqual(checkScreenButtons(keys),[]);
  assert.deepEqual(keys,original);
  assert.deepEqual(checkScreenButtons([row(5),row(-1),row(5)]),['重叠屏幕按钮 5']);
  for(const bad of [0,-2,9,1.5,'-1','5',true,null,undefined]){
    assert.throws(()=>checkScreenButtons([row(1),row(bad)]),/#2.*ScreenButton/);
  }
  assert.throws(()=>checkScreenButtons([{}]),/ScreenButton/);
});

// V10 used 0 for an unassigned button. Exercise the failure on the unchanged
// archive, then use in-memory copies for the unrelated runtime checks below.
function v10RuntimeFiles(){
  const files=unzipSync(fs.readFileSync(sampleZip)),v='LiuYan/LiuYan.vtube.json';
  const j=JSON.parse(Buffer.from(files[v]));
  for(const h of j.Hotkeys)if(h.Triggers.ScreenButton===0)h.Triggers.ScreenButton=-1;
  files[v]=asJson(j);
  return files;
}

test('空白证据或仅扩展名不足以认定制作完成',t=>{
  const f=fixture(t)(Buffer.alloc(4096));
  for(const kind of ['psd','moc','video','vtszip','archive','unsupported'])assert.throws(()=>inspectAsset(f,kind),/未通过/);
});
test('绑定源件目录和摘要，拒绝空壳绑定与缺脚本',t=>{
  const write=fixture(t),r=inspectAsset(write(pack(data)),'archive');
  assert.deepEqual(r.bindings,['data/rig.json']);assert.deepEqual(r.scripts,['build/编译.mjs']);
  assert.equal(r.entries.length,2);assert.match(r.entries[0].sha256,/^[\da-f]{64}$/);
  assert.throws(()=>inspectAsset(write(pack({...data,'data/rig.json':asJson({params:[1],meshes:[1]})})),'archive'),/绑定 JSON/);
  assert.throws(()=>inspectAsset(write(pack({'data/rig.json':data['data/rig.json']})),'archive'),/制作脚本/);
});
test('拒绝父目录、盘符、重名、可执行附件、损坏数据、伪造体积',t=>{
  const write=fixture(t);
  for(const k of ['../outside.txt','C:/x.json','a\\..\\b.txt','DATA/RIG.JSON','build/test.exe','NUL.png','payload.zip']) {
    assert.throws(()=>inspectAsset(write(pack({...data,[k]:Buffer.from('a')})),'archive'),/不可移植|冲突|只收录/);
  }
  const b=Buffer.from(pack(data));
  b[b.indexOf('unit')]^=1;
  assert.throws(()=>inspectAsset(write(b),'archive'),/CRC/);
  const large=Buffer.from(pack(data));
  large.writeUInt32LE(0x40000000,large.indexOf(Buffer.from('504b0102','hex'))+24);
  assert.throws(()=>inspectAsset(write(large),'archive'),/超限/);
});
test('真实精线、平涂及精修母稿能区分内容层与分组记录',local,()=>{
  for(const [f,n]of [['01_Flat/01_C008_全身精线.psd',357],['01_Flat/02_C008_分件平涂.psd',459],['02_Paint/03_C008_全身分件精修.psd',1015]]){
    const r=inspectAsset(path.join(dir,f),'psd');
    assert.equal(r.layers,n);assert.equal(r.groups,160);
    assert.deepEqual([r.width,r.height],[3548,7096]);
  }
});
test('真实视频样本及单眼模型，拒绝截断视频和仅保留头部的 MOC',local,t=>{
  const write=fixture(t);
  const clip=path.join(dir,'04_Render/movies/showcase.mp4');
  const v=inspectAsset(clip,'video');
  assert.deepEqual([v.width,v.height,v.frames,v.fps],[1080,1920,796,30]);
  const moc=path.join(dir,'03_Rig/samples/OneEye/OneEye.moc3');
  assert.equal(inspectAsset(moc,'moc').version,5);
  for(const [f,kind]of [[clip,'video'],[moc,'moc']])assert.throws(()=>inspectAsset(write(fs.readFileSync(f).subarray(0,1024)),kind));
});
test('重压缩可以通过，复用同一路径和内容变动被退回',local,t=>{
  const write=fixture(t),files=v10RuntimeFiles();
  assert.throws(()=>inspectAsset(sampleZip,'vtszip'),/ScreenButton/);
  const checked=write(zipSync(files,{level:1}));
  const sample=inspectAsset(checked,'vtszip');
  assert.deepEqual([sample.files,sample.parameters,sample.motions,sample.expressions],[25,77,8,9]);
  assert.equal(sample.modelSha256,inspectAsset(path.join(dir,'03_Rig/LiuYan/LiuYan.moc3'),'moc').sha256);
  const other=write(pack(files));
  assert.deepEqual(verifyRuntimeMatch(checked,other).runtimeSha256,sample.runtimeSha256);
  assert.throws(()=>verifyRuntimeMatch(checked,checked),/独立包/);
  const v='LiuYan/LiuYan.vtube.json';
  const changed=write(pack({...files,[v]:asJson({...JSON.parse(Buffer.from(files[v])),Name:'changed'})}));
  assert.throws(()=>verifyRuntimeMatch(checked,changed),/重建前后内容不同/);
});
test('运行包阻止纹理缺失、配置指错及参数失配',local,t=>{
  const write=fixture(t),files=v10RuntimeFiles();
  const check=(v,pattern)=>assert.throws(()=>inspectAsset(write(pack(v)),'vtszip'),pattern);
  const tex={...files};delete tex['LiuYan/textures/t01.png'];check(tex,/引用缺失/);
  const v='LiuYan/LiuYan.vtube.json',j=JSON.parse(Buffer.from(files[v]));
  j.ParameterSettings[0].OutputLive2D='NoSuchParameter';check({...files,[v]:asJson(j)},/清单外/);
  j.FileReferences.Model='../Other.model3.json';check({...files,[v]:asJson(j)},/不可移植/);
});


test('PSD 内嵌预览与真实回装逐像素比对，同尺寸异稿应退回',local,()=>{
  const a=path.join(dir,'01_Flat/02_C008_分件平涂');
  const b=path.join(dir,'02_Paint/03_C008_全身分件精修');
  const qa=verifyPsdPreview(a+'.psd',a+'.png');
  assert.equal(qa.rgbMax,0);assert.equal(qa.alphaMax,0);
  assert.throws(()=>verifyPsdPreview(a+'.psd',b+'.png'),/不一致/);
  assert.throws(()=>verifyPsdPreview(b+'.psd',path.join(dir,'00_Source/V09.png')),/原始尺寸/);
});

