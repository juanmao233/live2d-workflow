import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {init} from '../flow.mjs';
try{
 const s=init(process.argv[2]);
 console.log('工作目录',s.root,'\n'+s.next);
 if(process.platform==='win32'){
  const env={...process.env,L2D_REPORT:path.join(s.root,'审片.html')};
  const p=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','Invoke-Item -LiteralPath $env:L2D_REPORT'],{windowsHide:true,env});
  if(p.status!==0)throw Error('请直接打开 '+env.L2D_REPORT);
 }
}catch(e){console.error(e.message);process.exitCode=2}
