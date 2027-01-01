// Windows 单次练习。只向本机 Photoshop 传入内置模板和已校验的数据。
// 不从投件目录读取 JSX，不打开已有 PSD，不保存或关闭文档。
import {spawnSync} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import fs from 'node:fs';
import {penScript} from '../lib/pen.mjs';

try{
 const args=process.argv.slice(2);
 const wait=args[0]==='--wait';
 if(wait)args.shift();
 if(process.platform!=='win32'||args.length<1||args.length>2)throw Error('Windows 专用。用法 node tools/pen-photoshop.mjs [--wait] pen.json [x.json]');
 if(wait){
  const target=args.at(-1);
  if(fs.existsSync(target))throw Error('等待模式只接收指定的新文件，请另开练习目录');
  console.log('等待一次本地投件，最长五分钟。收到后将在 Photoshop 新建单件文档。');
  const until=Date.now()+300000;
  while(!fs.existsSync(target)&&Date.now()<until)await pause(500);
  if(!fs.existsSync(target))throw Error('等待结束，没有收到补点数据');
  await pause(650);
 }
 for(const file of args)if(!fs.lstatSync(file).isFile())throw Error('只接收普通 JSON 文件');
 const {data,script}=penScript(...args);
 console.log('坐标已核对，正在请求 Photoshop 创建 '+data.name+'，形状层 '+data.layers.length+' 个。');
 const ps=[
  "$ErrorActionPreference='Stop'",
  '[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)',
  '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)',
  '$jsx=[Console]::In.ReadToEnd()',
  '$app=New-Object -ComObject Photoshop.Application',
  '$app.Visible=$true',
  '$app.DoJavaScript($jsx)'
 ].join(';');
 const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{input:script,encoding:'utf8',windowsHide:true,timeout:120000});
 if(r.error||r.status!==0)throw Error(r.error?.message||r.stderr?.trim()||'请检查本机 Photoshop 及脚本自动化能力');
 const summary=r.stdout.trim();
 if(!summary.endsWith(' / '+data.layers.length+' / 1'))throw Error('Photoshop 返回的图层或路径数未通过核对，请检查新文档');
 console.log('Photoshop 已创建 '+summary+'。请另存 PSD 并重开检查，尚未自动保存或验收。');
}catch(e){console.error(e.message);process.exitCode=2}
