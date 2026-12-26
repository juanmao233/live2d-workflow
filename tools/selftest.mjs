import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {execute,init} from '../flow.mjs';
import {HOME,safe,hashFile,read} from '../lib/state.mjs';
import {samples} from '../test/fixtures.mjs';
import {compareImages} from '../lib/vision.mjs';

function check(){
 const index=path.join(HOME,'发行清单.json');
 if(fs.existsSync(index)){
  const manifest=read(index);
  assert.ok(manifest.files.length>50);
  for(const {path:p,sha256} of manifest.files)assert.equal(hashFile(safe(HOME,p)),sha256,'发行文件内容不同 '+p);
  console.log('已核对发行清单中的 '+manifest.files.length+' 个文件。');
 }else console.log('源码目录未附发行清单，跳过清单核对。');
 const s=execute(['doctor']);assert.equal(s.stages,14);assert.equal(s.checks,45);
 console.log('手册和调度程序已载入。共 14 步，45 条原册检查。');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'v57-check-'));
 try{
  const {ref:a,changed:b}=samples(tmp);
  assert.equal(compareImages(a,a,{mode:'structure'}).ok,true);
  const verdict=compareImages(a,b,{mode:'structure',scans:[{name:'行内空隙',x:.5,y:.5}]});
  assert.equal(verdict.ok,false);assert.ok(verdict.issues.some(e=>e.includes('行内空隙')));
  console.log('数值样本已验证同图一致、内部空隙丢失退回。');
  const opt={name:'离线验收样本'},r=init(a,opt,tmp),again=init(a,opt,tmp);
  assert.equal(r.resumed,false);assert.equal(again.resumed,true);
  assert.equal(execute(['audit'],r.root).current,'scope');
  assert.equal(read(execute(['read','--by','Checker'],r.root).file).questions.length,10);
  assert.throws(()=>execute(['next','--by','Checker'],r.root),/核验/);
  assert.throws(()=>execute(['release'],r.root),/签收/);
  console.log('已验证投图、恢复、核验题、越级拦截和未签收禁止发布。没有向 runs 写入项目。');
 }finally{
  if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^v57-check-[A-Za-z0-9]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true});
 }
 const missing=Object.keys(s.core).filter(k=>!s.core[k].ok);
 console.log('离线流程自检通过。');
 if(missing.length)console.warn('尚缺 '+missing.join('、')+'。请查看 node flow.mjs doctor，G12 实模核验当前不可用。');
 else console.log('运行依赖文件存在，兼容性仍需实模验证。');
 console.log('本次仅测离线流程。未验证真实角色、模型渲染或摄像头追踪。');
}
try{check()}catch(err){console.error('自检未通过。'+err.message);process.exitCode=2}

