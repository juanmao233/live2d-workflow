import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {samples,pixels} from './fixtures.mjs';
import {comparePixels} from '../lib/material.mjs';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'l2d-material-'));
after(()=>{if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^l2d-material-[A-Za-z0-9]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true})});
const {jpeg,ref,narrow}=samples(tmp);

test('原生输入核对：JPEG 拒绝充当层内 PNG',()=>{
  assert.throws(()=>comparePixels(jpeg,jpeg,jpeg),/PNG/);
});
test('原生输入核对：画幅或裁框变化阻断回装',()=>{
  assert.throws(()=>comparePixels(ref,narrow,narrow),/同尺寸/);
});

// Exercise the real PNG reader with three RGBA samples per row.
let sequence=0;
const hidden=[0,0,0,0],black=[0,0,0,255],white=[255,255,255,255];
const vectors={
  flat:  [[50,50,50,255],[100,120,130,128],hidden],
  shade: [[30,30,30,255],[60,80,90,128],hidden],
  mask:  [white,black,hidden],
  output:[[40,35,30,255],[60,80,90,128],hidden]
};
function run(overrides={},complete=true,material=true){
  const {flat,shade,mask,output}={...vectors,...overrides};
  const files=[flat,shade,mask,...(complete?[output]:[])].map(row=>pixels(tmp,'rgba-'+(++sequence)+'.png',[row]));
  return comparePixels(files[0],files[1],files[2],files[3],material);
}
test('允许分层起影，未提交材质时仅核对边界',()=>{
  assert.deepEqual(run({},false),{visible:2,allowed:1,changed:0});
});
test('白色采用区内仅调颜色，原件半透明边缘不动',()=>{
  assert.deepEqual(run(),{visible:2,allowed:1,changed:1});
});
test('保持原样确实没有有效像素变动',()=>{
  assert.deepEqual(run({output:vectors.shade}),{visible:2,allowed:1,changed:0});
});
test('蒙版不得覆盖原物件的透明孔洞',()=>{
  assert.throws(()=>run({mask:[white,black,white]}),/越出原件/);
});
test('物件外的透明颜色即使不同也不计入采用量',()=>{
  const [a,b]=vectors.shade;
  assert.equal(run({output:[a,b,[120,90,80,0]]}).changed,0);
});
test('黑色禁止区改变一个蓝色通道也阻断',()=>{
  assert.throws(()=>run({output:[vectors.output[0],[60,80,91,128],hidden]}),/允许区以外/);
});
test('二分阶段改变半透明边缘一个值就退回',()=>{
  assert.throws(()=>run({shade:[vectors.shade[0],[60,80,90,129],hidden]},false),/Alpha/);
});
test('回装后允许区内透明度仍不可改',()=>{
  assert.throws(()=>run({output:[[40,35,30,254],vectors.output[1],hidden]}),/Alpha/);
});
test('未指定有效采用区域时禁止更改',()=>{
  assert.throws(()=>run({mask:[black,black,hidden]}),/采用区域为空/);
});
test('红色通道亮度不能冒充白色授权，禁止区也需要灰阶',()=>{
  assert.throws(()=>run({mask:[[255,0,0,255],black,hidden]}),/灰阶/);
  assert.throws(()=>run({mask:[white,[0,0,64,1],hidden]}),/灰阶/);
});
test('透明像素中的隐藏 RGB 不算授权或可见杂色',()=>{
  const r=run({mask:[white,black,[255,10,63,0]]});
  assert.equal(r.allowed,1);
});
test('蒙版权限要求灰度与不透明度相乘后不少于 128',()=>{
  for(const denied of [[255,255,255,1],[127,127,127,255],[255,255,255,127],[180,180,180,181]]){
    assert.throws(()=>run({mask:[denied,black,hidden]}),/采用区域为空/);
  }
  for(const granted of [[128,128,128,255],[255,255,255,128],[180,180,180,182]]){
    assert.equal(run({mask:[granted,black,hidden]}).allowed,1);
  }
});
test('无材质件可使用全黑或完全透明的蒙版，二分与交接阶段一致',()=>{
  for(const mask of [[black,black,black],[hidden,hidden,[255,255,255,0]]]){
    const props={mask,output:vectors.shade};
    for(const complete of [true,false]){
      assert.deepEqual(run(props,complete,false),{visible:2,allowed:0,changed:0});
    }
  }
});
test('无材质件不可使用白色或灰色授权，禁改区仍检查像素',()=>{
  for(const m of [white,[1,1,1,1]]){
    assert.throws(()=>run({mask:[m,black,hidden]},false,false),/全黑或全透明/);
  }
  assert.throws(()=>run({mask:[black,black,black]},true,false),/允许区以外/);
  assert.throws(()=>run({},true,'false'),/材质开关/);
});

