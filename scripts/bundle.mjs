// Build and re-read both archives. Never include snapshots, local image files or SDKs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {zipSync,unzipSync} from 'fflate';
import {HOME,safe} from '../lib/state.mjs';
import {config,digest,verifySource} from './check.mjs';
verifySource();
const json=(p)=>JSON.parse(fs.readFileSync(safe(HOME,p),'utf8'));
const {name,version}=json('package.json'),base=name+'-'+version;
assert(/^[A-Za-z0-9.-]+$/.test(base));
const dist=safe(HOME,'dist',false);fs.mkdirSync(dist,{recursive:true});
const sums=[];
for(const variant of ['source','deps']){
 const files=[...config.source,...(variant==='deps'?Object.keys(config.deps):[])].sort();
 const bundle={},meta={version,variant,algorithm:'SHA-256',files:[]};
 for(const key of files){
  const bytes=fs.readFileSync(safe(HOME,key));
  if(config.deps[key])assert.equal(digest(bytes),config.deps[key]);
  bundle[base+'/'+key]=bytes;
  meta.files.push({path:key,bytes:bytes.length,sha256:digest(bytes)});
 }
 // Source builds are editable. The installed package has its own static manifest.
 if(variant==='deps')bundle[base+'/发行清单.json']=Buffer.from(JSON.stringify(meta,null,2)+'\n');
 const bytes=zipSync(bundle,{level:6,mtime:new Date(2025,0,1)}),file=base+'-'+variant+'.zip';
 const out=safe(dist,file,false);fs.writeFileSync(out,bytes);
 const fresh=fs.readFileSync(out),opened=unzipSync(fresh);
 assert.deepEqual(Object.keys(opened).sort(),Object.keys(bundle).sort());
 for(const [k,v] of Object.entries(bundle))assert.equal(digest(opened[k]),digest(v),k);
 console.log(file,fresh.length,'bytes',Object.keys(opened).length,'files');
 sums.push(digest(fresh)+'  '+file);
}
fs.writeFileSync(safe(dist,'SHA256SUMS.txt',false),sums.join('\n')+'\n');
console.log(sums.join('\n'));
