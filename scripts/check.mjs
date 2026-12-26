// Source and release checks. Packaging never walks a user's inbox or runs directory.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {HOME,stages,checks} from '../lib/contract.mjs';
import {safe} from '../lib/state.mjs';
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export const config=JSON.parse(fs.readFileSync(safe(HOME,'scripts/files.json'),'utf8'));
const excluded=/^(?:runs|local|dist|private|output|sandbox|node_modules)\//i;
const types=/\.(?:css|html|js|mjs|cs|csv|cmd|json|md|yml|txt)$|^\.(?:gitignore|gitattributes)$/i;
const machine=/(?:[A-Z]:[\\/]+(?:Users[\\/]|[0-9]{2}_|Apps[\\/])|AppData[\\/]Local|codex:\/\/threads|thread:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{32,})/i;
export function verifySource(){
 const paths=new Set(config.source);
 assert.equal(paths.size,config.source.length);
 const names=new Set([...paths].map(p=>p.toLowerCase()));assert.equal(names.size,paths.size,'case collision');
 if(fs.existsSync(path.join(HOME,'.git'))){
  const git=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:HOME,encoding:'utf8',windowsHide:true});
  assert.equal(git.status,0,git.stderr);
  assert.deepEqual(git.stdout.split('\0').filter(Boolean).sort(),[...paths].sort(),'Git 文件与发行白名单不同，请逐项核对');
 }
 let links=0;
 for(const file of paths){
  assert(types.test(file)&&!excluded.test(file)&&(!file.startsWith('inbox/')||file==='inbox/README.md'),file);
  const f=safe(HOME,file),sz=fs.statSync(f);assert(sz.isFile()&&sz.size>0&&sz.size<512*1024,file);
  const data=fs.readFileSync(f,'utf8');
  assert(!data.includes('\0')&&!machine.test(data),'发现需复查的路径、文本或凭据 '+file);
  if(!/\.(md|html)$/.test(file))continue;
  const re=file.endsWith('.md')?/\]\(([^)\n]+)\)/g:/\b(?:href|src)="([^"]+)"/g;
  for(const [,url] of data.matchAll(re)){
   if(url.startsWith('#')){if(file.endsWith('.html'))assert(data.includes('id="'+url.slice(1)+'"'),url);continue}
   if(/^https?:\/\//.test(url))continue;
   if(url.startsWith('mailto:')){assert.equal(url,'mailto:18814373745@163.com',file);continue}
   const key=path.posix.join(path.posix.dirname(file),decodeURIComponent(url.split('#')[0]));
   assert(paths.has(key)||(key.endsWith('/')&&config.source.some(x=>x.startsWith(key))),file+' -> '+url);links++;
  }
 }
 for(const file of ['README.md','LICENSE.md','00_从这里开始.html','docs/teaching.md']){
  const page=fs.readFileSync(safe(HOME,file),'utf8');
  for(const value of ['苔吟工作室','18814373745@163.com','459478566'])assert(page.includes(value),file+' 缺少 '+value);
  assert(/苔吟(?!工作室)/u.test(page),file+' 缺少进群答案');
 }
 const lock=JSON.parse(fs.readFileSync(safe(HOME,'package-lock.json'),'utf8'));
 assert.equal(lock.version,JSON.parse(fs.readFileSync(safe(HOME,'package.json'),'utf8')).version);
 assert.equal(stages.length,14);assert.equal(Object.keys(checks).length,45);
 const guide=spawnSync(process.execPath,['scripts/guide.mjs','--check'],{cwd:HOME,encoding:'utf8',windowsHide:true});assert.equal(guide.status,0,guide.stderr);
 const rows=Object.entries(config.deps);
 for(const [key,h] of rows){
  assert(/^node_modules\/(pngjs|fflate|jpeg-js)\//.test(key),key);
  assert.equal(digest(fs.readFileSync(safe(HOME,key))),h,'依赖不同，请先 npm ci --ignore-scripts 并核对 '+key);
 }
 for(const name of Object.keys(lock.packages).filter(Boolean)){
  for(const file of ['LICENSE','package.json'])assert(config.deps[name+'/'+file],name+' 缺少 '+file);
 }
 console.log('已核对 '+paths.size+' 个源文件、'+links+' 个相对链接、'+rows.length+' 个依赖文件、14 个阶段和 45 项检查。');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))verifySource();
