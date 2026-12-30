import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const HOME=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const MANUAL=path.join(HOME,'manual');
export const book='02_三道工序制作手册.md', brief='03_新角色模板/00_新角色制作任务书.md', list='03_新角色模板/01_三道工序验收表.csv';
const csv=fs.readFileSync(path.join(MANUAL,list),'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).slice(1);
export const checks=Object.fromEntries(csv.map(line=>[...line.matchAll(/"((?:[^"]|"")*)"/g)].map(m=>m[1].replaceAll('""','"'))).map(row=>[row[0],row[3]]));
const add=(id,section,title,description,ids,spec,chapters)=>({id,section,title,description,chapters,checks:ids?ids.split(' ').map(id=>({id,label:checks[id]})):[],required:spec.split('|').map(a=>{const [key,kind,description]=a.split(':');return {key,kind,description}})});
export const stages=[
 add('scope','立项','确定原设与首件','对照原画圈定三个必须保留的设计及禁改范围。写清设备、动作上限、材质边界、回退点与验收机位。勾线前先核对素体、脸、局部回装与临时分组。三类首件登记可见依据、遮挡推定和创作者判断。','01 02 03 04 43 44','brief:md:新角色任务书，须按本角色填写|plan:json:原画地标、保护区域、能力与首件范围|art:json:绘制样张和共同画布上的落位|flowGuide:image:原设同位的首件临时分色或遮挡标注','02 03 16'),
 add('pilotBase','首件','三组首件的结构与平涂','眼或嘴、特征遮挡件、跨关节衣料先各做一个。登记同位原件、地标、路径和遮挡补底，按已确认分组描线，检查独显、遮挡和双向轻摆复位。','','line:psd:首件精线和路径|flat:psd:首件平涂分层|objects:json:三件以上独立平涂、坐标与路径来源|aligned:image:首件平涂回装原位置的全身单图，保留其他部位原设|hidden:image:移开前件检查补底|trial:json:高风险静态试件的独显、双向试摆与重开对照','03 04 16'),
 add('pilotLight','首件','确认首件体积与投影','沿已验收的原件画明暗。将照明、自身转折与跨件遮挡分别记录，关闭细节仍看得懂。','','shadows:json:每件同位二分、允许采用蒙版和影形依据|self:image:仅自身暗面|cast:image:仅跨件投影|complete:image:完整二分','05'),
 add('pilotPaint','首件','先看眼神和头肩','逐件领取材质任务，引用已验二分和原始光色依据。仅采用允许区域。不改轮廓，验局部、组合、原设同位三栏。','','painted:json:逐件采用记录与回填成品|portrait:image:与锁定头像同画幅的头肩回装|comparison:image:原设、二分、回装三栏|art:md:重点观察睫束、眼睑、发流、冷暖和主次','06 07'),
 add('pilotRun','首件','最小模型与回正','从三件已审静态结果另存副本，独立小样先跑完开闭与复位、遮挡件转动、跨关节运动。逐组检查首帧、换件和复位，三组均通过才可扩批。','','eye:moc:单眼或口型小模型|feature:moc:特征遮挡件小模型|cloth:moc:跨关节衣料小模型|eyeReplay:video:眼口回放|featureReplay:video:特征遮挡回放|clothReplay:video:关节回放|results:json:三组静态来源、首帧对照、测试输入、最难帧、复位与退回依据','08 16'),
 add('flat','工序一','全身正式平涂','核对素体和站姿。先分色与发流，再描精线、遮挡补底和按件平涂。只有此时才允许扩大到全身。','05 06 07 08 09','body:image:素体与原图对位|flow:image:发流同位分色|line:psd:正式精线和路径|flat:psd:分层平涂 PSD|flatView:image:同画幅透明全身平涂|objects:json:全部物件台账与本件平涂|reopen:md:独显、补底和重开记录','03 04'),
 add('light','工序二','全身二分与发组','依平涂确定全身到发群的明暗。每个主要投影必须有来源、受影物和消失条件。','10 11 12','shadows:json:按已验物件逐项提交原位二分和允许区域|self:image:全身仅自身暗面|cast:image:全身仅投影|complete:image:全身完整二分|lightReview:md:关掉材质后的体积判定','05'),
 add('paint','工序二','分材质回装','按件申请授权，先头肩后全身。每批绑定同位轮廓与二分、光色依据、采用区域和返回样本。核对明暗极性和跨批拼接。','13 14 15','painted:json:逐件材质采用记录|portrait:image:同位头肩回装|comparison:image:原设、二分与回装同位比较|art:md:跨批色温和拼接检查','06'),
 add('handoff','工序二','静态母稿交接','独显、移开、组合、试摆复位及重开。核对可见图、补底和原始身份。冻结验收副本后再开始全身绑定。','16 17 18','paintPSD:psd:已重开的分层精修母稿|staticView:image:同画幅透明整装|reset:image:试摆并重新打开后的复位图|clean:json:逐件清理、独显和组合图|reopen:md:实际软件、结果及未测试范围','07'),
 add('minimum','工序三','单眼与基础五官','从静态副本另存运动件，按原组映射。先导出单眼，后验最小五官。查近闭眼交接及口型冲突。','19 20 21','mapping:json:静态物件与运动件映射|eye:moc:单眼模型|minimum:moc:最小五官模型|replay:video:开闭、视线、口型及清除回放|controls:md:互斥、临界值与复位','08'),
 add('space','工序三','裸头投影和遮挡','先裸头四栏，后独立物件。核对支撑面、射线与父链，留出非关键角。反向检查露底和真孔。','22 23 24 25 26 27','projection:json:相机、支撑面、留出角和误差|vertex:json:顶点、UV 与表面对应依据|four:video:裸头四栏实测|occlusion:md:露出物、固定边、补宽及反向验证','09 10'),
 add('motion','工序三','动作、物理与跟踪','先看主动作，逐轴扫端点和中间值，最后重新解算物理。验证急停、反向、回落、临界闭眼、表情清除与手袖。','28 29 30 31 32 33 34 35 36','model:moc:实际联调的全身模型|rig:json:绑定再制数据|trace:json:固定输入及不重复的采样轨迹|primary:video:物理关闭|physics:video:物理重新解算|tests:json:运动及参数回归|controls:md:输入、热键与实测界限','11 12 13'),
 add('candidate','封存','隔离复建与独立审片','检查原画、静态母稿、无物理无表情的运行默认帧。运行文件按相对路径复建比对。结构、视觉、实机分栏，未测不可写通过。','37 38 39 40 41 42 45','neutral:image:同画幅实模默认姿态|runtime:vtszip:正式 VTS 候选 ZIP|rebuilt:vtszip:独立工作目录的复建 ZIP|show:video:同输入实模回放|rebuild:json:隔离路径与可复现命令|recipe:md:再制入口、依赖、编辑边界与回退|visual:md:独立美术结论及反例|device:md:实际设备、已测和未测|experience:json:经验表，适用范围、例外、单项变化和回退版|source:archive:制作源、绑定和脚本归档 ZIP','14 15 16'),
 add('approval','签收','创作者签收','停止生产，交给创作者按候选摘要决定采用或退回。未签收不得正式发布或安装。','','approval:owner:实际采用人对包摘要的明确决定','15 16')
];
export const lookup=id=>stages.find(s=>s.id===id);
export const allIds=stages.flatMap(s=>s.checks.map(c=>c.id)).sort();
if(allIds.length!==45||allIds.join()!==Object.keys(checks).sort().join())throw Error('验收表不完整或存在重复检查');
// The proof picker is a hint only. The actual allowlist is reconstructed from this contract at review.
const sources=[
 'plan brief','brief','brief','plan brief',
 'body','flatView objects comparison_flatStructure','flow line','flat objects reopen','flatView flat reopen',
 'shadows self','complete lightReview','cast shadows',
 'comparison','painted art','comparison art',
 'clean reopen','reset reopen comparison_staticReset','paintPSD clean',
 'mapping','eye replay','minimum replay controls',
 'vertex projection','four projection','four projection','occlusion vertex','occlusion four','four occlusion',
 'primary physics','primary physics','physics primary','trace tests controls','primary physics tests','controls rig','primary physics','physics primary controls','physics primary',
 'show coreReport rebuild','visual comparison_modelToOriginal comparison_modelToStatic','device rebuild','recipe','rebuilt rebuild','recipe',
 'plan','plan brief','experience'
];
export const proofKeys=id=>sources[Number(id)-1].split(' ');
for(const s of stages)for(const c of s.checks){
 c.allowed=proofKeys(c.id);
 if(!c.allowed.some(k=>s.required.some(r=>r.key===k)))throw Error('核验依据未登记 '+c.id)
}
export const limits=['face','feature','cloth'];
export const idRe=/^[A-Za-z][A-Za-z0-9_-]{0,59}$/;
export const first=['pilotBase','pilotLight','pilotPaint'];
export function upstream(stage){return first.includes(stage)?['pilotBase','pilotLight','pilotPaint']:['flat','light','paint']}
export function draft(stage,ids=[],pilotIds=[]) {
 const name=stage.id;
 const rows=f=>({items:ids.map(f)});
 const samples=pilotIds.length?pilotIds:['Eye','Feature','Cloth'];
 const assets=Object.fromEntries(stage.required.map(x=>[x.key,x.key+'.'+({image:'png',moc:'moc3',video:'mp4',archive:'zip',vtszip:'zip'}[x.kind]||x.kind)]));
 const files={};
 if(name==='scope')files.plan={purpose:'',dailyCamera:'',device:'',actionLimit:'',hardestMotion:'',noChange:['','',''],pilots:limits.map((type,i)=>({type,id:samples[i],test:'',expected:'',rollback:'',basis:'',occlusion:'',decision:''})),regions:limits.map(key=>({name:key,box:[0,0,0,0]})),scans:[],anchors:['眼角','下巴','肩缝'].map(name=>({name,xy:[-1,-1]})),tools:{psd:'',image:'',rig:'',core:''}};
 if(assets.objects)files.objects={items:samples.map((id,i)=>({id,group:i<2?'head':'body',material:true,path:'items/'+id+'.png',layer:'',origin:[-1,-1],scale:1,hidden:'',flow:''}))};
 if(assets.shadows)files.shadows=rows(id=>({id,path:'shade/'+id+'.png',mask:'mask/'+id+'.png',self:'',casts:[]}));
 if(assets.painted)files.painted=rows(id=>({id,path:'paint/'+id+'.png',job:'',reason:''}));
 if(assets.clean)files.clean=rows(id=>({id,solo:'solo/'+id+'.png',group:'group/'+id+'.png',finding:''}));
 if(assets.mapping)files.mapping=rows(id=>({id,motion:[],reason:''}));
 if(name==='pilotRun')files.results={items:samples.map(id=>({id,staticSha256:'',mapping:'',firstView:'first/'+id+'.png',input:'',frame:-1,reset:'',finding:''}))};
 if(name==='space')files.projection={camera:{},surfaces:[],heldOut:[],errors:[]};
 if(name==='motion')files.tests={frames:0,flips:null,collapsed:null,visibleErrors:null,reset:'',limits:''};
 if(name==='candidate')files.experience={subject:'',baseline:'',oneChange:'',evidence:'',adoptWhen:'',exception:'',rollback:'',nextTest:''};
 if(name==='candidate')files.rebuild={sourceRoot:'',isolatedRoot:'',command:'',core:'',referenceFrame:'',deviceTest:'untested',caveats:''};
 return {assets,files}
}

