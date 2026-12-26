import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {HOME,loadV10ForRecheck,load,hashFile,append,blank,policy} from '../lib/state.mjs';
test('1.1 视觉比较器与已审 1.0 同摘要',()=>{
 assert.equal(hashFile(path.join(HOME,'lib/vision.mjs')),'bcbf8d43113406369cbb5e1ecb2895e86a03258dd0bfd6d1e5c4554ffd3a6779')
});
test('拒绝其他项目复验，不能以历史读入选项放开普通档案锁',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'v57-fork-'));
 try{
  const s=blank(tmp);append(s,'init',{name:'check',...policy(),engine:'old'},'temporary fixture');
  assert.throws(()=>load(tmp),/冻结版本/);
  assert.throws(()=>loadV10ForRecheck(tmp,s.last),/暂存副本/);
  assert.throws(()=>append(s,'revalidated',{previousHead:s.last},'invalid'),/原始 G12/);
  assert.deepEqual(fs.readdirSync(path.join(tmp,'ledger')),['0000001.json'])
 }finally{if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^v57-fork-[A-Za-z0-9]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true})}
})
