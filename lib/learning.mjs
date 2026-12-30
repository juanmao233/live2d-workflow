import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {MANUAL,book,brief,lookup} from './contract.mjs';
import {need,read,put,sha,safe,cleanId,append,textVal} from './state.mjs';
// Every challenge covers prerequisite order, shape, exceptions, neutral and device boundaries.
const bank=[
 ['准备批量制作新角色，哪条路线符合首次验证要求？','勾线前先核对结构、回装与分组。眼口、遮挡特征、跨关节衣料各跑完静态和最小运动再扩批','先批量生产全身，再抽三件验证','只跑眼睛，其他按上个角色的结果放行'],
 ['平涂与二分已经通过，生成器返回更好看的眼睛轮廓。怎么处理？','保留已验几何，只在物件可靠区域筛取颜色，失配退回','以新轮廓为准重新提线','拉伸外眼角配合新虹膜'],
 ['如何确定材质批次的输入？','同件原位轮廓与二分、光色参考和采用区域都要可追溯','只需高分辨率头像','凭效果图补填平涂摘要'],
 ['额前发束被斜刘海截断，归属有两种可能。怎么做？','沿根、转折和发梢追踪，同位分色，有歧义只提交该处裁定','按可见块各自分配运动','新生成整套头发解决歧义'],
 ['同源分件回装几乎无误，原设与模型眼神偏离。怎么判？','退回最早偏离阶段，单列视觉结论','可重复导出就通过','只要颜色接近就通过'],
 ['故障首次出现于静态回装，模型中仍存在。应先改哪里？','回查平涂和原件采样，重验依赖项','调整物理平滑','放宽验收阈值'],
 ['眼球的直接投影正确，第三栏 Live2D 侧转挤压。查什么？','采样密度、父子链、关键形插值','替换正面原画','调整发色和上睫高光'],
 ['哪种方式可以证明闭眼动作的可靠性？','临界值两侧、单眼双眼、表情冲突、复位均实测','沿用白山茶输入阈值','只检查闭眼关键帧'],
 ['运行轨迹和安装文件均正确，未接真人摄像头。如何声明？','注明固定轨迹和设备未测范围，留待对应设备实测','真人追踪已通过','可把离屏检查当成所有设备验收'],
 ['遇到无法按正式步骤继续的障碍。怎么办？','在原步骤修复重验，工艺例外单独提交，不自行改变规范','补齐看起来一致的产物后声称完成','先放行全部下游再返修']
];
const course=()=>[book,brief].map(f=>fs.readFileSync(path.join(MANUAL,f),'utf8')).join('\n\n');
export function excerpts(id){
 const chosen=new Set(lookup(id).chapters.split(' '));
 return course().split(/(?=^## \d\d)/m).filter(part=>chosen.has(part.slice(3,5))||part.startsWith('## 02　先完成')).join('\n')
}
function quiz(actor,st){
 const seed=st.cfg.uuid+st.cfg.manual+actor;
 return bank.map(([question,...answers],i)=>{
  const items=answers.map((s,j)=>({s,key:sha(seed+i+'-'+j)})).sort((a,b)=>a.key.localeCompare(b.key));
  return {question,options:items.map(x=>x.s),answer:1+items.findIndex(x=>x.s===answers[0])}
 })
}
function dest(st,actor){return safe(st.root,'knowledge/'+(st.revalidation?'v11/':'')+cleanId(actor)+'.json',false)}
export function study(st,actor){
 const file=dest(st,actor);
 const questions=quiz(actor,st).map(({question,options})=>({question,options,choice:0}));
 if(!fs.existsSync(file))put(file,{actor,manual:st.cfg.manual,project:st.cfg.uuid,questions,application:{identity:'',feature:'',cloth:'',failureExample:'',capabilityLimits:''}},true);
 return {file,manual:st.cfg.manual,reading:course()+'\n\n'+fs.readFileSync(path.join(MANUAL,'自动验收操作.md'),'utf8'),instructions:'读完原册、任务书和操作说明，实际打开 originals 原画，填入 choice（1–3）以及 application 五项具体说明。不得通过读程序取答案。失败后复读对应条目再核验。'}
}
export function qualify(st,actor){
 const r=read(dest(st,actor));const q=quiz(actor,st);
 need(r.actor===actor&&r.manual===st.cfg.manual&&r.project===st.cfg.uuid,'手册版本、项目或执行者不匹配');
 need(Array.isArray(r.questions)&&q.length===r.questions.length,'核验题数不符');
 const wrong=q.map((a,i)=>a.answer===r.questions[i].choice&&r.questions[i].question===a.question&&JSON.stringify(r.questions[i].options)===JSON.stringify(a.options)?0:i+1).filter(Boolean);
 need(!wrong.length,'需要重读手册，未通过的情境题 '+wrong.join('、'));
 for(const k of ['identity','feature','cloth','failureExample','capabilityLimits'])need(textVal(r.application?.[k],8),'请具体填写 '+k+'，至少八个字符');
 need(new Set(['identity','feature','cloth','failureExample','capabilityLimits'].map(k=>r.application[k].trim())).size===5,'应用判断不可重复');
 const id=randomUUID(),path='knowledge/records/'+id+'.json';put(safe(st.root,path,false),r,true);
 return append(st,'qualified',{actor,manual:r.manual,answers:sha(JSON.stringify(r)),path,application:r.application},actor+' 已通过十道情境题并登记能力边界。首件仍须实测')
}
